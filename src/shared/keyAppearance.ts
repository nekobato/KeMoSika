import type {
  KeyboardKeyAppearance,
  KeyboardKeyData,
  KeyboardKeyImageState,
  NineSliceInsets
} from "./types";
import { DEFAULT_KEY_IMAGES, getStoredImageSource, resolveKeyboardKeyImages } from "./imageAssets.ts";

export const MAX_NINE_SLICE_INSET = 100_000;
export type ImageDimensions = { width: number; height: number };

const standardImageIds = new Set([
  "", "key_default", "key_active", "default_key_normal", "default_key_pressed"
]);

/** Keep the default cyan label legible without changing the saved text or custom colors. */
export const keyLabelStyle = (
  color: string, isDown: boolean, imageId: string
): { color: string; textShadow?: string } => {
  if (!isDown || color.trim().toLowerCase() !== "#71d4fe") return { color };
  if (!imageId || imageId === DEFAULT_KEY_IMAGES.keyActive) return { color: "#17252d" };

  // Archives and browser displays alias image IDs. Retain the chosen color on
  // unknown backgrounds and outline it so matching fills cannot hide the label.
  return { color, textShadow: "1px 0 #17252d, -1px 0 #17252d, 0 1px #17252d, 0 -1px #17252d" };
};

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
  if (appearance.type === "image" && resolveKeyboardKeyImages(key.images)[state] === imageId) return key;
  const nineSlice = { ...appearance.nineSlice };
  delete nineSlice[state];
  return {
    ...key,
    images: { ...resolveKeyboardKeyImages(key.images), [state]: imageId },
    appearance: { ...appearance, type: "image", nineSlice }
  };
};

/** 従来の初期値を全ての四辺エディタで共有する。 */
export const initialInsets = ({ width, height }: ImageDimensions): NineSliceInsets => {
  const horizontal = Math.min(12, Math.floor(width / 4));
  const vertical = Math.min(12, Math.floor(height / 4));
  return { top: vertical, right: horizontal, bottom: vertical, left: horizontal };
};

/** 一辺だけを調整し、反対側の指定を変えずに中央を1 px 残す。 */
export const insetLimit = (dimensions: ImageDimensions, insets: NineSliceInsets, edge: keyof NineSliceInsets): number => {
  const opposite = { top: "bottom", right: "left", bottom: "top", left: "right" } as const;
  const size = edge === "top" || edge === "bottom" ? dimensions.height : dimensions.width;
  return Math.max(0, Math.min(MAX_NINE_SLICE_INSET, size - 1 - insets[opposite[edge]]));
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

/** 拡大・縮小済みのガイドの移動量を元画像の整数値に戻し、反対側を動かさない。 */
export const draggedInset = (
  image: ImageDimensions, display: ImageDimensions, initial: NineSliceInsets, side: keyof NineSliceInsets,
  dx: number, dy: number
): number => {
  if (display.width <= 0 || display.height <= 0) return initial[side];
  const horizontal = side === "left" || side === "right";
  const offset = horizontal ? dx * image.width / display.width : dy * image.height / display.height;
  const value = initial[side] + (side === "right" || side === "bottom" ? -offset : offset);
  return Math.max(0, Math.min(Math.round(value), insetLimit(image, initial, side)));
};
