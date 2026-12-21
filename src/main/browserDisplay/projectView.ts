/** Project a validated layout and native input into display-only records. */
import type { KeyboardLockState } from "../../shared/app-api";
import type { VisualizerInputEvent } from "../../shared/input";
import type { LayoutData, MouseButtonCode, MouseData, NineSliceInsets } from "../../shared/types";
import type { DisplayFrame, DisplayItem, DisplayLayout } from "../../shared/browserDisplay";
import { resolveKeySurface } from "../../shared/keyAppearance.ts";
import { createScrollActivityTracker } from "../../shared/scrollActivity.ts";
import { getActiveKeyboardCodes, isKeyboardKeyActive } from "../../renderer/src/utils/keyActivation.ts";
import { resolveKeyboardKeyCharacter } from "../../renderer/src/utils/keyText.ts";
import { keyCodeMap } from "../../renderer/src/utils/keyCodes.ts";
import { mouseButtonDefinitions } from "../mouse-buttons.ts";
import {
  DEFAULT_MOUSE_BASE_IMAGE_ID, DEFAULT_MOUSE_BUTTON_IMAGE_IDS, resolveMouseVisualLayers
} from "../../renderer/src/components/mouseLayers.ts";
import {
  createMouseMotionState, registerMousePosition, stepMouseMotion,
  type MouseMotionPose
} from "../../renderer/src/utils/mouseMotion.ts";

/** Imported records may contain extra fields. Copy just the four validated edges. */
const edges = (value?: NineSliceInsets) => value && ({
  top: value.top, right: value.right, bottom: value.bottom, left: value.left
});

/** Reuse the visualizer's implicit base and button images without exporting unused layers. */
const mouseImages = (data: MouseData) => resolveMouseVisualLayers({
  baseImageId: data.images.mouseDefault,
  fallbackBaseImageId: DEFAULT_MOUSE_BASE_IMAGE_ID,
  fallbackButtonImageIds: DEFAULT_MOUSE_BUTTON_IMAGE_IDS,
  buttonOverlays: data.buttonOverlays,
  pressedButtons: mouseButtonDefinitions.map(({ code }) => code)
});

/** Construct a positive list of render properties. Never spread a persisted item. */
export const projectLayout = (layout: LayoutData) => {
  const sources = new Map<string, string>();
  const buttons = new Set<MouseButtonCode>();

  /** Alias each visible image once, independent of its local filename. */
  const asset = (id: string): string => {
    if (!id) return "";
    if (!sources.has(id)) sources.set(id, "a" + sources.size);
    return sources.get(id)!;
  };

  const items = layout.keys.map((item): DisplayItem => {
    const { x, y, width, height, rotation } = item;
    if (item.type === "decoration") {
      return { type: "decoration", x, y, width, height, rotation, image: asset(item.image) };
    }
    const geometry = { x, y, width, height, rotation, shadow: item.shadow };
    if (item.type === "mouse") {
      const { baseImageId, buttonLayers } = mouseImages(item);
      const buttonOverlays = {} as MouseData["buttonOverlays"];
      for (const { name, code } of mouseButtonDefinitions) {
        const layer = buttonLayers.find(({ button }) => button === name);
        if (layer) buttons.add(code);
        buttonOverlays[name] = { default: "", active: layer ? asset(layer.imageId) : "" };
      }
      const { size, color, speedSensitivity, images } = item.ring;
      return {
        type: "mouse", ...geometry, buttonOverlays,
        ring: { size, color, speedSensitivity, images: {
          ring: asset(images.ring), pointer: asset(images.pointer)
        } },
        images: {
          mouseDefault: asset(baseImageId), mouseLeftClick: "", mouseRightClick: "",
          mouseMiddleClick: "", mouseScrollUp: "", mouseScrollDown: ""
        }
      };
    }

    const normal = resolveKeySurface(item, false);
    const active = resolveKeySurface(item, true);
    const text = item.text;
    return {
      type: "key", ...geometry,
      appearance: normal.imageId || active.imageId ? {
        type: "image", nineSlice: {
          keyDefault: edges(normal.nineSlice), keyActive: edges(active.nineSlice)
        }
      } : { type: "standard" },
      images: { keyDefault: asset(normal.imageId), keyActive: asset(active.imageId), keyLocked: "" },
      text: text?.isVisible ? {
        isVisible: true, normalCharacter: text.character ?? text.normalCharacter,
        x: text.x, y: text.y, size: text.size, font: text.font, color: text.color,
        shift: text.shift?.isEnabled ? {
          isEnabled: true, character: text.shift.character, changeOnCapsLock: false
        } : undefined
      } : undefined
    };
  });
  const view: DisplayLayout = {
    width: layout.width, height: layout.height, items, assets: [...sources.values()]
  };
  return { view, sources, buttons };
};

/** Strip sample timestamps, including those on interpolated trail endpoints. */
const pose = ({ angle, speed }: MouseMotionPose): MouseMotionPose => ({ angle, speed });

/** Publish only changes observable on the chosen layout, with no input history. */
export const createProjector = (
  layout: LayoutData, buttons: Set<MouseButtonCode>,
  locks: () => KeyboardLockState, publish: (frame: DisplayFrame) => void
) => {
  const down = new Set<number>();
  const held = new Set<MouseButtonCode>();
  const mouse = layout.keys.some(item => item.type === "mouse");
  const frame: DisplayFrame = { lit: [], shifted: [] };
  let motion = createMouseMotionState();
  let timer: ReturnType<typeof setInterval> | undefined;
  let previous = "";
  let disposed = false;

  /** Ignore auto-repeat and invisible changes, including unassigned keys. */
  const flush = (): void => {
    if (disposed) return;
    if (mouse) frame.mouse = { buttons: [...held], scrollDirections: scroll.snapshot() };
    const next = JSON.stringify(frame);
    if (next !== previous) {
      previous = next;
      publish({ ...frame });
    }
  };
  const scroll = createScrollActivityTracker({ onChange: flush });

  /** Determine text variants on the game PC, including lock and modifier aliases. */
  const keyboard = (): void => {
    const state = locks();
    const codes = [...down].map(key => keyCodeMap[key]).filter((c): c is string => !!c);
    const active = getActiveKeyboardCodes(codes, state);
    const modifiers = { shiftPressed: active.includes("shift"), capsLockActive: state.capsLock };
    frame.lit = [];
    frame.shifted = [];
    layout.keys.forEach((item, i) => {
      if (item.type !== "key") return;
      if (isKeyboardKeyActive(item.codeMap, active, item.activationMode)) frame.lit.push(i);
      const label = item.text;
      if (label?.isVisible && label.shift?.isEnabled &&
          resolveKeyboardKeyCharacter(label, modifiers) !== (label.character ?? label.normalCharacter)) {
        frame.shifted.push(i);
      }
    });
    flush();
  };

  /** Run the existing motion integrator only until the ring comes to rest. */
  const animate = (): void => {
    if (timer) return;
    let last = performance.now();
    timer = setInterval(() => {
      const timestamp = performance.now();
      const step = stepMouseMotion(motion, { timestamp, delta: timestamp - last, reducedMotion: false });
      last = timestamp;
      motion = step.state;
      frame.motion = { current: pose(step.visualState.current), trail: step.visualState.trail.map(pose) };
      flush();
      if (step.isSettled) {
        clearInterval(timer);
        timer = undefined;
      }
    }, 17);
  };

  /** Only this side of the boundary sees key codes and absolute coordinates. */
  const input = (event: VisualizerInputEvent): void => {
    if (disposed) return;
    if (event.kind === "key") {
      if (event.action === "pressed") {
        if (down.has(event.keycode)) return;
        down.add(event.keycode);
      } else down.delete(event.keycode);
      keyboard();
    } else if (mouse && event.kind === "mouse-button" && buttons.has(event.button)) {
      if (event.action === "pressed") held.add(event.button);
      else held.delete(event.button);
      flush();
    } else if (mouse && event.kind === "scroll") {
      scroll.register(event.direction);
    } else if (mouse && event.kind === "mouse-move") {
      const sample = registerMousePosition(motion, {
        x: event.x, y: event.y, timestamp: performance.now()
      });
      motion = sample.state;
      if (sample.hasMotion) animate();
    }
  };

  /** Suppress timer callbacks after the display has been revoked. */
  const dispose = (): void => {
    disposed = true;
    clearInterval(timer);
    scroll.reset();
  };

  keyboard();
  return { input, dispose };
};
