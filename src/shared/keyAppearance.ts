import type {
  KeyboardKeyAppearance,
  KeyboardKeyData,
  KeyboardKeyImageState,
  NineSliceInsets
} from "./types";
import { getStoredImageSource, resolveKeyboardKeyImages } from "./imageAssets.ts";

export const MAX_NINE_SLICE_INSET = 100_000;
export type ImageDimensions = { width: number; height: number };

const standardImageIds = new Set([
  "", "key_default", "key_active", "default_key_normal", "default_key_pressed"
]);

/** Materialize the legacy default before archive imports remap image IDs. */
export const resolveKeyAppearance = (
  key: Pick<KeyboardKeyData, "appearance" | "images">
): KeyboardKeyAppearance => key.appearance ?? {
  type: Object.values(key.images).every((id) => standardImageIds.has(id))
    ? "standard"
    : "image"
};

export const normalizeKeyboardKeyAppearance = (
  key: KeyboardKeyData
): KeyboardKeyData => {
  const appearance = resolveKeyAppearance(key);
  return {
    ...key,
    appearance,
    images: appearance.type === "image"
      ? resolveKeyboardKeyImages(key.images)
      : { ...key.images }
  };
};

/** A missing pressed image reuses both the normal image and its slicing. */
export const resolveKeySurface = (key: KeyboardKeyData, isDown: boolean) => {
  const appearance = resolveKeyAppearance(key);
  if (appearance.type === "standard") return { imageId: "", nineSlice: undefined };
  const images = resolveKeyboardKeyImages(key.images);
  const state: KeyboardKeyImageState = isDown && images.keyActive
    ? "keyActive"
    : "keyDefault";
  return { imageId: images[state], nineSlice: appearance.nineSlice?.[state] };
};

/** A replacement image gets its own, initially unsliced, configuration. */
export const replaceKeyImage = (
  key: KeyboardKeyData,
  state: KeyboardKeyImageState,
  imageId: string
): KeyboardKeyData => {
  const appearance = resolveKeyAppearance(key);
  const nineSlice = { ...appearance.nineSlice };
  delete nineSlice[state];
  return {
    ...key,
    images: { ...resolveKeyboardKeyImages(key.images), [state]: imageId },
    appearance: { ...appearance, type: "image", nineSlice }
  };
};

/** Keep a non-empty source center, including when a different image is loaded. */
export const clampNineSliceInsets = (
  insets: NineSliceInsets,
  dimensions: ImageDimensions
): NineSliceInsets => {
  const pair = (start: number, end: number, size: number): [number, number] => {
    const a = Number.isFinite(start) ? Math.max(0, Math.floor(start)) : 0;
    const b = Number.isFinite(end) ? Math.max(0, Math.floor(end)) : 0;
    const available = Math.max(0, size - 1);
    const scale = a + b > available ? available / (a + b) : 1;
    return [Math.floor(a * scale), Math.floor(b * scale)];
  };
  const [left, right] = pair(insets.left, insets.right, dimensions.width);
  const [top, bottom] = pair(insets.top, insets.bottom, dimensions.height);
  return { top, right, bottom, left };
};

/** Percent slices also work for SVGs whose viewBox differs from their size. */
export const createNineSliceStyle = (
  imageId: string,
  insets: NineSliceInsets,
  dimensions: ImageDimensions,
  resolveImage = getStoredImageSource
): Record<string, string> => {
  const source = resolveImage(imageId);
  if (!source || !Number.isFinite(dimensions.width) || !Number.isFinite(dimensions.height)
    || dimensions.width <= 0 || dimensions.height <= 0) return {};
  const edges = clampNineSliceInsets(insets, dimensions);
  const values = [edges.top, edges.right, edges.bottom, edges.left];
  const sizes = [dimensions.height, dimensions.width, dimensions.height, dimensions.width];
  return {
    borderImageSource: `url("${source}")`,
    borderImageSlice: `${values.map((v, i) => `${v / sizes[i] * 100}%`).join(" ")} fill`,
    borderImageWidth: values.map((v) => `${v}px`).join(" "),
    borderImageRepeat: "stretch"
  };
};
