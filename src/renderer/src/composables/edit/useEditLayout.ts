/** キーとマウスの初期値を現行版と共有する。 */
import { useStore } from "@/store";
import { nanoid } from "nanoid/non-secure";
import { DEFAULT_MOUSE_SPEED_SENSITIVITY } from "@/constants/mouseMotion";
import type { KeyboardKeyData, MouseData } from "@shared/types";

type Point = { x: number; y: number };

/** 指定した中心に A キーを作る。 */
export const createKey = (point: Point): KeyboardKeyData => ({
  id: `key-${nanoid()}`,
  type: "key",
  codeMap: ["A"],
  activationMode: "any",
  x: point.x - 24,
  y: point.y - 24,
  width: 48,
  height: 48,
  rotation: 0,
  shadow: true,
  text: {
    isVisible: true,
    normalCharacter: "A",
    shift: {
      isEnabled: false,
      character: "A",
      changeOnCapsLock: true
    },
    x: 0,
    y: 0,
    size: 24,
    color: "#71d4fe"
  },
  images: {
    keyDefault: "",
    keyActive: "",
    keyLocked: ""
  }
});

/** 指定した中心にマウスを作る。 */
export const createMouse = (point: Point): MouseData => ({
  id: `mouse-${nanoid()}`,
  type: "mouse",
  x: point.x - 24,
  y: point.y - 24,
  width: 48,
  height: 48,
  rotation: 0,
  shadow: true,
  buttonOverlays: {
    left: { default: "", active: "" },
    right: { default: "", active: "" },
    middle: { default: "", active: "" },
    x1: { default: "", active: "" },
    x2: { default: "", active: "" }
  },
  ring: {
    size: 48,
    color: "#ffffff",
    speedSensitivity: DEFAULT_MOUSE_SPEED_SENSITIVITY,
    images: {
      ring: "",
      pointer: ""
    }
  },
  images: {
    mouseDefault: "",
    mouseLeftClick: "",
    mouseMiddleClick: "",
    mouseRightClick: "",
    mouseScrollUp: "",
    mouseScrollDown: ""
  }
});

/** 旧画面では従来の左上座標を、新画面では指定した中心を用いる。 */
export const useEditLayout = () => {
  const store = useStore();

  /** 追加できたときだけ新しい ID を返す。 */
  const place = (kind: "key" | "mouse", point?: Point) => {
    const layout = store.activeLayout;
    if (!layout) return;
    const center = point ?? { x: layout.width / 2 + 24, y: layout.height / 2 + 24 };
    const item = kind === "key" ? createKey(center) : createMouse(center);
    if (store.addItem(layout.id, item)) return item.id;
  };
  return { addKey: () => place("key"), addMouse: () => place("mouse"), place };
};
