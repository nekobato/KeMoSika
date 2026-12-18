import {
  EventType,
  UiohookKey,
  WheelDirection,
  type UiohookKeyboardEvent,
  type UiohookMouseEvent,
  type UiohookWheelEvent
} from "uiohook-napi";
import type { VisualizerInputEvent } from "@shared/input";
import type { ScrollDirection } from "@shared/types";
import { isMouseButtonCode } from "./mouse-buttons.ts";

type UiohookInputEvent =
  | UiohookKeyboardEvent
  | UiohookMouseEvent
  | UiohookWheelEvent;

const modifierPairs = [
  [UiohookKey.Shift, UiohookKey.ShiftRight],
  [UiohookKey.Meta, UiohookKey.MetaRight],
  [UiohookKey.Ctrl, UiohookKey.CtrlRight],
  [UiohookKey.Alt, UiohookKey.AltRight]
] as const;

/**
 * macOS 版 libuiohook は左右共通のフラグで押下を判定する。
 * 両側が押されているときに届く同じ側の再押下は、その側の解放に直す。
 */
export const createMacModifierNormalizer = () => {
  const held = new Set<number>();

  /** 他のキーや、片側だけの重複入力には干渉しない。 */
  const normalize = (event: VisualizerInputEvent): VisualizerInputEvent => {
    if (event.kind !== "key") return event;
    const { keycode } = event;
    const pair = modifierPairs.find(
      ([left, right]) => keycode === left || keycode === right
    );
    if (!pair) return event;

    const [left, right] = pair;
    if (event.action === "released" || (held.has(left) && held.has(right))) {
      held.delete(keycode);
      return { ...event, action: "released" };
    }
    held.add(keycode);
    return event;
  };

  /** 入力フックの再開時に前回の押下を持ち越さない。 */
  const reset = (): void => held.clear();

  return { normalize, reset };
};

const getScrollDirection = (
  event: UiohookWheelEvent
): ScrollDirection | null => {
  if (event.rotation === 0) return null;

  if (event.direction === WheelDirection.VERTICAL) {
    return event.rotation < 0 ? "up" : "down";
  }

  if (event.direction === WheelDirection.HORIZONTAL) {
    return event.rotation < 0 ? "left" : "right";
  }

  return null;
};

/**
 * Converts native hook events into the minimal renderer input contract.
 * Native-only metadata such as wheel amount and modifier flags is omitted.
 */
export const normalizeVisualizerInput = (
  event: UiohookInputEvent
): VisualizerInputEvent | null => {
  switch (event.type) {
    case EventType.EVENT_KEY_PRESSED:
      return { kind: "key", action: "pressed", keycode: event.keycode };
    case EventType.EVENT_KEY_RELEASED:
      return { kind: "key", action: "released", keycode: event.keycode };
    case EventType.EVENT_MOUSE_PRESSED:
    case EventType.EVENT_MOUSE_RELEASED:
      if (!isMouseButtonCode(event.button)) return null;
      return {
        kind: "mouse-button",
        action:
          event.type === EventType.EVENT_MOUSE_PRESSED
            ? "pressed"
            : "released",
        button: event.button
      };
    case EventType.EVENT_MOUSE_MOVED:
      return { kind: "mouse-move", x: event.x, y: event.y };
    case EventType.EVENT_MOUSE_WHEEL: {
      const direction = getScrollDirection(event);
      return direction === null ? null : { kind: "scroll", direction };
    }
    case EventType.EVENT_MOUSE_CLICKED:
      return null;
  }
};
