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
