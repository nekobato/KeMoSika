import assert from "node:assert/strict";
import test from "node:test";
import {
  EventType,
  UiohookKey,
  WheelDirection,
  type UiohookKeyboardEvent,
  type UiohookMouseEvent,
  type UiohookWheelEvent
} from "uiohook-napi";
import {
  createMacModifierNormalizer,
  normalizeVisualizerInput
} from "./input-normalizer.ts";

const commonEvent = {
  time: 1,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false
};

const keyboardEvent = (
  type:
    | EventType.EVENT_KEY_PRESSED
    | EventType.EVENT_KEY_RELEASED,
  keycode = 30
): UiohookKeyboardEvent => ({
  ...commonEvent,
  type,
  keycode
});

const mouseEvent = (
  type:
    | EventType.EVENT_MOUSE_CLICKED
    | EventType.EVENT_MOUSE_PRESSED
    | EventType.EVENT_MOUSE_RELEASED
    | EventType.EVENT_MOUSE_MOVED,
  button: unknown = 1
): UiohookMouseEvent => ({
  ...commonEvent,
  type,
  x: 120,
  y: 240,
  button,
  clicks: 1
});

const wheelEvent = (
  direction: WheelDirection,
  rotation: number
): UiohookWheelEvent => ({
  ...commonEvent,
  type: EventType.EVENT_MOUSE_WHEEL,
  x: 120,
  y: 240,
  clicks: 1,
  amount: 12,
  direction,
  rotation
});

test("normalizes keyboard press and release actions", () => {
  assert.deepEqual(
    normalizeVisualizerInput(
      keyboardEvent(EventType.EVENT_KEY_PRESSED)
    ),
    { kind: "key", action: "pressed", keycode: 30 }
  );
  assert.deepEqual(
    normalizeVisualizerInput(
      keyboardEvent(EventType.EVENT_KEY_RELEASED)
    ),
    { kind: "key", action: "released", keycode: 30 }
  );
});

test("repairs the first release of paired macOS modifiers", () => {
  const normalizer = createMacModifierNormalizer();
  const pairs = [
    [UiohookKey.Shift, UiohookKey.ShiftRight],
    [UiohookKey.Meta, UiohookKey.MetaRight],
    [UiohookKey.Ctrl, UiohookKey.CtrlRight],
    [UiohookKey.Alt, UiohookKey.AltRight]
  ];
  for (const [left, right] of pairs) {
    for (const [first, second] of [[left, right], [right, left]]) {
      const press = { kind: "key", action: "pressed", keycode: first } as const;
      const other = { ...press, keycode: second };
      const release = { ...press, action: "released" } as const;
      assert.deepEqual(normalizer.normalize(press), press);
      assert.deepEqual(normalizer.normalize(other), other);
      assert.deepEqual(normalizer.normalize(press), release);
      assert.deepEqual(normalizer.normalize(press), press);
      assert.deepEqual(normalizer.normalize(other), { ...other, action: "released" });
      assert.deepEqual(normalizer.normalize(release), release);
    }
  }
});

test("preserves repeats and resets held modifiers between sessions", () => {
  const normalizer = createMacModifierNormalizer();
  const left = { kind: "key", action: "pressed", keycode: UiohookKey.Shift } as const;
  const right = { ...left, keycode: UiohookKey.ShiftRight };
  const meta = { ...left, keycode: UiohookKey.Meta };
  const letter = { ...left, keycode: UiohookKey.A };
  for (const key of [left, meta, left, right, letter, letter, meta]) {
    assert.deepEqual(normalizer.normalize(key), key);
  }
  normalizer.reset();
  assert.deepEqual(normalizer.normalize(right), right);
  assert.deepEqual(normalizer.normalize(left), left);
});

test("normalizes supported mouse button transitions", () => {
  assert.deepEqual(
    normalizeVisualizerInput(
      mouseEvent(EventType.EVENT_MOUSE_PRESSED, 4)
    ),
    { kind: "mouse-button", action: "pressed", button: 4 }
  );
  assert.deepEqual(
    normalizeVisualizerInput(
      mouseEvent(EventType.EVENT_MOUSE_RELEASED, 4)
    ),
    { kind: "mouse-button", action: "released", button: 4 }
  );
});

test("drops unsupported mouse buttons and click-only events", () => {
  assert.equal(
    normalizeVisualizerInput(
      mouseEvent(EventType.EVENT_MOUSE_PRESSED, 99)
    ),
    null
  );
  assert.equal(
    normalizeVisualizerInput(mouseEvent(EventType.EVENT_MOUSE_CLICKED)),
    null
  );
});

test("normalizes mouse movement without native event metadata", () => {
  assert.deepEqual(
    normalizeVisualizerInput(mouseEvent(EventType.EVENT_MOUSE_MOVED)),
    { kind: "mouse-move", x: 120, y: 240 }
  );
});

test("maps vertical wheel rotation to up and down", () => {
  assert.deepEqual(
    normalizeVisualizerInput(wheelEvent(WheelDirection.VERTICAL, -1)),
    { kind: "scroll", direction: "up" }
  );
  assert.deepEqual(
    normalizeVisualizerInput(wheelEvent(WheelDirection.VERTICAL, 1)),
    { kind: "scroll", direction: "down" }
  );
});

test("maps horizontal wheel rotation to left and right", () => {
  assert.deepEqual(
    normalizeVisualizerInput(wheelEvent(WheelDirection.HORIZONTAL, -1)),
    { kind: "scroll", direction: "left" }
  );
  assert.deepEqual(
    normalizeVisualizerInput(wheelEvent(WheelDirection.HORIZONTAL, 1)),
    { kind: "scroll", direction: "right" }
  );
});

test("drops zero-rotation wheel input", () => {
  assert.equal(
    normalizeVisualizerInput(wheelEvent(WheelDirection.VERTICAL, 0)),
    null
  );
});
