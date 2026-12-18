/** Controls how a keyboard item matches its configured key codes. */
export type KeyActivationMode = "any" | "all";

export type MouseButtonName = "left" | "right" | "middle" | "x1" | "x2";
export type MouseButtonCode = 1 | 2 | 3 | 4 | 5;
export type ScrollDirection = "up" | "down" | "left" | "right";

export type KeyboardKeyImageState = "keyDefault" | "keyActive";

/** Insets measured in the source image's intrinsic pixels. */
export type NineSliceInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type KeyboardKeyAppearance = {
  type: "standard" | "image";
  /** An absent state uses ordinary image stretching. */
  nineSlice?: Partial<Record<KeyboardKeyImageState, NineSliceInsets>>;
};

export type KeyboardKeyTextData = {
  isVisible: boolean;
  /** Current normal-state text. Older layouts may only have `character`. */
  normalCharacter?: string;
  /** Legacy normal-state text retained for persisted-layout compatibility. */
  character?: string;
  shift?: {
    isEnabled: boolean;
    character: string;
    changeOnCapsLock: boolean;
  };
  x?: number;
  y?: number;
  size: number;
  color: string;
  font?: string;
};

export type KeyboardKeyData = {
  id: string;
  type: "key";
  codeMap: string[];
  /** Defaults to `any` when loading layouts created by older versions. */
  activationMode?: KeyActivationMode;
  width: number;
  height: number;
  x: number;
  y: number;
  rotation: number;
  shadow?: boolean;
  /** Older layouts infer this from their standard or custom image references. */
  appearance?: KeyboardKeyAppearance;
  images: {
    keyDefault: string;
    keyActive: string;
    keyLocked: string;
  };
  text?: KeyboardKeyTextData;
};

export type MouseData = {
  id: string;
  type: "mouse";
  width: number;
  height: number;
  x: number;
  y: number;
  rotation: number;
  shadow?: boolean;
  buttonOverlays: Record<
    MouseButtonName,
    { default: string; active: string }
  >;
  ring: {
    size: number;
    color: string;
    /** Defaults to 50 for layouts created before speed visualization. */
    speedSensitivity?: number;
    images: {
      ring: string;
      pointer: string;
    };
  };
  images: {
    mouseDefault: string;
    mouseLeftClick: string;
    mouseRightClick: string;
    mouseMiddleClick: string;
    mouseScrollUp: string;
    mouseScrollDown: string;
  };
};

export type imageType =
  | "keyDefault"
  | "keyActive"
  | "mouseDefault"
  | "mouseLeftClick"
  | "mouseRightClick"
  | "mouseMiddleClick"
  | "mouseScrollUp"
  | "mouseScrollDown"
  | "ring"
  | "pointer"
  | "leftDefault"
  | "leftActive"
  | "rightDefault"
  | "rightActive"
  | "middleDefault"
  | "middleActive"
  | "x1Default"
  | "x1Active"
  | "x2Default"
  | "x2Active";

/** 入力に反応しない画像。画像 ID を付け替えてもレイヤーの位置と名前を区別できる。 */
export type DecorationData = {
  id: string;
  type: "decoration";
  image: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type LayoutItemData = KeyboardKeyData | MouseData | DecorationData;
export type LayoutData = {
  id: string;
  name: string;
  width: number;
  height: number;
  background: {
    color: string;
    image: string;
  };
  keys: LayoutItemData[];
};

export type LayoutItemImage = {
  /** 一覧の表示に限って使う元の画像名。 */
  label?: string;
  id: string;
  fileName: string;
};

export type CanvasSettings = {
  width: number;
  height: number;
};

export type MouseState = {
  buttons: MouseButtonCode[];
  scrollDirections: ScrollDirection[];
};
