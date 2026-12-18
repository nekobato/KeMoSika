/** 編集画面・ファイル入出力・配信の比較に共用する、検証専用のレイアウト。 */
import type { DecorationData, KeyboardKeyData, LayoutData, MouseData } from "../../shared/types";

/** 画面01の座標を持つキーを作り、呼び出しごとに独立した設定を返す。 */
const key = (code: string, x: number, y: number, width = 80): KeyboardKeyData => ({
  id: "key-" + code, type: "key", x, y, width, height: 80, rotation: 0,
  codeMap: [code === "space" ? "Space" : code], activationMode: "any", shadow: true,
  appearance: { type: "standard" },
  images: { keyDefault: "", keyActive: "", keyLocked: "" },
  text: {
    isVisible: true, normalCharacter: code === "space" ? "ジャンプ" : code === "shift" ? "Shift" : code,
    size: 30, color: "#2856D5", x: 0, y: 0
  }
});

/** 5ボタンを個別に変更できるマウスを作る。 */
const mouse = (): MouseData => ({
  id: "mouse-1", type: "mouse", x: 776, y: 72, width: 112, height: 176, rotation: 0,
  shadow: true,
  ring: { size: 180, color: "#3067DE", speedSensitivity: 50, images: { ring: "", pointer: "" } },
  images: {
    mouseDefault: "", mouseLeftClick: "", mouseRightClick: "", mouseMiddleClick: "",
    mouseScrollUp: "", mouseScrollDown: ""
  },
  buttonOverlays: {
    left: { default: "", active: "" }, right: { default: "", active: "" },
    middle: { default: "", active: "" }, x1: { default: "", active: "" },
    x2: { default: "", active: "" }
  }
});

/** H01、C01、N02 で使う空のレイアウト。 */
export const emptyLayout = (): LayoutData => ({
  id: "qa-empty", name: "空のレイアウト", width: 800, height: 400,
  background: { color: "#252525", image: "" }, keys: []
});

/** 6個全体、4個選択、1個だけの編集、マウスとの混在を比較する。 */
export const gameLayout = (): LayoutData => ({
  id: "qa-game", name: "ゲーム用", width: 960, height: 320,
  background: { color: "#00FF00", image: "" },
  keys: [
    key("W", 312, 72), key("A", 220, 164), key("S", 312, 164), key("D", 404, 164),
    key("shift", 64, 164, 144), key("space", 496, 164, 224), mouse()
  ]
});

/** 旧文字・外観省略・重なり・回転・異なる四辺を同時に確認する。 */
export const layeredLayout = (): LayoutData => {
  const old = key("A", 198, 106);
  delete old.appearance;
  delete old.activationMode;
  old.text = {
    character: "A", size: 22, color: "#21436C", isVisible: true,
    shift: { isEnabled: true, character: "a", changeOnCapsLock: true }
  };
  const rotated = key("B", 248, 132, 148);
  rotated.rotation = 30;
  rotated.text = { ...old.text, shift: undefined };
  rotated.images = { keyDefault: "key_default", keyActive: "key_active", keyLocked: "" };
  rotated.appearance = {
    type: "image",
    nineSlice: {
      keyDefault: { top: 8, right: 9, bottom: 10, left: 11 },
      keyActive: { top: 3, right: 4, bottom: 5, left: 6 }
    }
  };
  const plain = key("C", 442, 120);
  delete plain.text;
  const input = mouse();
  input.buttonOverlays.right.active = "default_mouse_generated_right_active_v1";
  input.images.mouseLeftClick = "default_mouse_left_click";
  return {
    ...gameLayout(), id: "qa-layers", name: "画像と重なり",
    background: { color: "#263148", image: "default_key_normal" },
    keys: [old, rotated, plain, input]
  };
};

/** 画面41の Space に重なる画像。名前と参照先は配信に送らない。 */
export const sampleDecoration = (): DecorationData => ({
  type: "decoration", id: "decoration-private-id", name: "おやすみ", image: "private-image",
  x: 554, y: 100, width: 108, height: 94, rotation: 0
});

/** 同じ画像をキーの前後に置いて識別子の再割り当てを検証する。 */
export const decoratedLayout = (): LayoutData => {
  const game = gameLayout();
  const item = sampleDecoration();
  game.keys.unshift({ ...item, id: "second-private-id", rotation: 16, x: 248 });
  game.keys.splice(-1, 0, item);
  return game;
};
