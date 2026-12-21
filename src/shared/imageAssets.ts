import type { KeyboardKeyData, LayoutItemImage } from "./types";

export const imageIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;
export const imageFileNamePattern = /^[a-zA-Z0-9_-]{1,128}\.(png|svg)$/;

export const DEFAULT_KEY_IMAGES: KeyboardKeyData["images"] = {
  keyDefault: "default_key_normal",
  keyActive: "default_key_pressed",
  keyLocked: ""
};

export const DEFAULT_KEY_IMAGE_RECORDS: readonly LayoutItemImage[] = [
  { id: DEFAULT_KEY_IMAGES.keyDefault, fileName: "default_key_normal.svg" },
  { id: DEFAULT_KEY_IMAGES.keyActive, fileName: "default_key_pressed.svg" }
];

/** 画像トレイから選べる同梱の飾り。元の画像ファイルと初期の表示サイズは別に管理する。 */
export const DECORATION_IMAGES = [
  { id: "decoration_sleep_v1", fileName: "decoration_sleep_v1.png", label: "おやすみ", width: 108, height: 94 },
  { id: "decoration_cloud_v1", fileName: "decoration_cloud_v1.svg", label: "雲", width: 72, height: 72 },
  { id: "decoration_star_v1", fileName: "decoration_star_v1.svg", label: "星", width: 56, height: 56 }
] as const;

/** 既定の画像と利用者が取り込んだ画像を同じライブラリで選べるようにする。 */
export const DEFAULT_IMAGE_RECORDS: readonly LayoutItemImage[] = [
  ...DEFAULT_KEY_IMAGE_RECORDS, ...DECORATION_IMAGES.map(({ id, fileName, label }) => ({ id, fileName, label }))
];

/** Resolves image IDs without assuming a particular stored file format. */
export const getStoredImageSource = (imageId: string): string =>
  imageIdPattern.test(imageId) ? `media://images/${imageId}` : "";

/** Gives older image-free keys the same replaceable default images as new keys. */
export const resolveKeyboardKeyImages = (
  images: KeyboardKeyData["images"]
): KeyboardKeyData["images"] => ({
  ...images,
  keyDefault: images.keyDefault || DEFAULT_KEY_IMAGES.keyDefault,
  keyActive:
    images.keyActive || (images.keyDefault ? "" : DEFAULT_KEY_IMAGES.keyActive)
});
