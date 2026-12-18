import type {
  ConfigData,
  ImageSaveBufferInput,
  LayoutExportInput,
  LayoutImportArchiveInput,
  LayoutImportPathInput,
  VisualizerStartOptions
} from "@shared/app-api";
import type {
  KeyActivationMode,
  LayoutData,
  LayoutItemData
} from "@shared/types";
import { mouseButtonNames } from "./mouse-buttons.ts";
import { maxImageBufferBytes } from "../shared/imageInput.ts";
import { imageFileNamePattern, imageIdPattern } from "../shared/imageAssets.ts";
import { MAX_NINE_SLICE_INSET, resolveKeyAppearance } from "../shared/keyAppearance.ts";

const maxIdLength = 128;
const maxTextLength = 10_000;
const maxImportArchiveBufferBytes = 100 * 1024 * 1024;
const maxCanvasSize = 4096;
const defaultBackground: LayoutData["background"] = {
  color: "#252525",
  image: ""
};
const defaultKeyActivationMode: KeyActivationMode = "any";
const defaultMouseSpeedSensitivity = 50;
const mouseSpeedSensitivityRange = { min: 1, max: 100 } as const;

/**
 * Returns whether the value is a non-null object with string keys.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Throws an IPC payload validation error when the condition is false.
 */
function assertPayload(
  condition: boolean,
  message: string
): asserts condition {
  if (!condition) {
    throw new Error(`Invalid IPC payload: ${message}`);
  }
}

/**
 * Asserts that a value is a bounded string.
 */
function assertString(
  value: unknown,
  fieldName: string,
  maxLength = maxTextLength
): asserts value is string {
  assertPayload(typeof value === "string", `${fieldName} must be a string`);
  assertPayload(value.length <= maxLength, `${fieldName} is too long`);
}

/**
 * Asserts that a value is a finite number inside an allowed range.
 */
function assertNumber(
  value: unknown,
  fieldName: string,
  min = -maxCanvasSize,
  max = maxCanvasSize
): asserts value is number {
  assertPayload(typeof value === "number", `${fieldName} must be a number`);
  assertPayload(Number.isFinite(value), `${fieldName} must be finite`);
  assertPayload(value >= min && value <= max, `${fieldName} is out of range`);
}

/**
 * Asserts that a value is an optional boolean.
 */
function assertOptionalBoolean(
  value: unknown,
  fieldName: string
): asserts value is boolean | undefined {
  assertPayload(
    value === undefined || typeof value === "boolean",
    `${fieldName} must be a boolean`
  );
}

/**
 * Asserts that a value is an array of bounded strings.
 */
function assertStringArray(
  value: unknown,
  fieldName: string
): asserts value is string[] {
  assertPayload(Array.isArray(value), `${fieldName} must be an array`);
  value.forEach((item, index) => assertString(item, `${fieldName}[${index}]`));
}

/**
 * Asserts that a keyboard activation mode is supported.
 */
function assertKeyActivationMode(
  value: unknown,
  fieldName: string
): asserts value is KeyActivationMode {
  assertPayload(
    value === "any" || value === "all",
    `${fieldName} must be any or all`
  );
}

/**
 * Asserts that a value is a safe image file name.
 */
function assertImageFileName(value: unknown, fieldName: string): void {
  assertString(value, fieldName, maxIdLength);
  assertPayload(
    imageFileNamePattern.test(value),
    `${fieldName} must be a PNG or SVG file name`
  );
}

/**
 * Asserts that a value is a persisted image metadata record.
 */
function assertImageRecord(
  value: unknown,
  fieldName: string
): asserts value is ConfigData["images"][number] {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertString(value.id, `${fieldName}.id`, maxIdLength);
  if (value.label !== undefined) assertString(value.label, `${fieldName}.label`, 256);
  assertImageFileName(value.fileName, `${fieldName}.fileName`);
}

/**
 * Asserts that a value is a layout background object.
 */
function assertBackground(
  value: unknown,
  fieldName: string
): asserts value is LayoutData["background"] {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertString(value.color, `${fieldName}.color`);
  assertString(value.image, `${fieldName}.image`, maxIdLength);
}

/**
 * Asserts that a value is a key image reference object.
 */
function assertKeyImages(
  value: unknown,
  fieldName: string
): asserts value is Extract<LayoutItemData, { type: "key" }>["images"] {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertString(value.keyDefault, `${fieldName}.keyDefault`, maxIdLength);
  assertString(value.keyActive, `${fieldName}.keyActive`, maxIdLength);
  assertString(value.keyLocked ?? "", `${fieldName}.keyLocked`, maxIdLength);
}

/** Validate appearance data from IPC and imported archives before rendering. */
export function assertKeyAppearance(value: unknown, fieldName: string): void {
  if (value === undefined) return;
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertPayload(value.type === "standard" || value.type === "image", `${fieldName}.type must be standard or image`);
  if (value.nineSlice === undefined) return;
  assertPayload(isRecord(value.nineSlice), `${fieldName}.nineSlice must be an object`);
  for (const [state, insets] of Object.entries(value.nineSlice)) {
    assertPayload(state === "keyDefault" || state === "keyActive", `${fieldName}.nineSlice has an unsupported image state`);
    assertPayload(isRecord(insets), `${fieldName}.nineSlice.${state} must be an object`);
    for (const edge of ["top", "right", "bottom", "left"]) {
      const field = `${fieldName}.nineSlice.${state}.${edge}`;
      assertNumber(insets[edge], field, 0, MAX_NINE_SLICE_INSET);
      assertPayload(Number.isInteger(insets[edge]), `${field} must be an integer`);
    }
  }
}

/**
 * Asserts that a value is a mouse image reference object.
 */
function assertMouseImages(
  value: unknown,
  fieldName: string
): asserts value is Extract<LayoutItemData, { type: "mouse" }>["images"] {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertString(value.mouseDefault, `${fieldName}.mouseDefault`, maxIdLength);
  assertString(value.mouseLeftClick, `${fieldName}.mouseLeftClick`, maxIdLength);
  assertString(value.mouseRightClick, `${fieldName}.mouseRightClick`, maxIdLength);
  assertString(
    value.mouseMiddleClick,
    `${fieldName}.mouseMiddleClick`,
    maxIdLength
  );
  assertString(value.mouseScrollUp, `${fieldName}.mouseScrollUp`, maxIdLength);
  assertString(value.mouseScrollDown, `${fieldName}.mouseScrollDown`, maxIdLength);
}

/**
 * Asserts that a value is a mouse button overlay image object.
 */
function assertButtonOverlays(
  value: unknown,
  fieldName: string
): asserts value is Extract<
  LayoutItemData,
  { type: "mouse" }
>["buttonOverlays"] {
  assertPayload(isRecord(value), `${fieldName} must be an object`);

  mouseButtonNames.forEach((button) => {
    const overlay = value[button];
    assertPayload(isRecord(overlay), `${fieldName}.${button} must be an object`);
    assertString(overlay.default, `${fieldName}.${button}.default`, maxIdLength);
    assertString(overlay.active, `${fieldName}.${button}.active`, maxIdLength);
  });
}

/**
 * Asserts that a value is a mouse ring setting object.
 */
function assertMouseRing(
  value: unknown,
  fieldName: string
): asserts value is Extract<LayoutItemData, { type: "mouse" }>["ring"] {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertNumber(value.size, `${fieldName}.size`, 0, maxCanvasSize);
  assertString(value.color, `${fieldName}.color`);
  assertNumber(
    value.speedSensitivity,
    `${fieldName}.speedSensitivity`,
    mouseSpeedSensitivityRange.min,
    mouseSpeedSensitivityRange.max
  );
  assertPayload(isRecord(value.images), `${fieldName}.images must be an object`);
  assertString(value.images.ring, `${fieldName}.images.ring`, maxIdLength);
  assertString(value.images.pointer, `${fieldName}.images.pointer`, maxIdLength);
}

/**
 * Asserts that a value is a text overlay object when present.
 */
function assertOptionalText(value: unknown, fieldName: string): void {
  if (value === undefined) return;

  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertOptionalBoolean(value.isVisible, `${fieldName}.isVisible`);
  assertPayload(
    value.character !== undefined || value.normalCharacter !== undefined,
    `${fieldName}.character or ${fieldName}.normalCharacter is required`
  );
  if (value.character !== undefined) {
    assertString(value.character, `${fieldName}.character`);
  }
  if (value.normalCharacter !== undefined) {
    assertString(value.normalCharacter, `${fieldName}.normalCharacter`);
  }
  if (value.shift !== undefined) {
    assertPayload(isRecord(value.shift), `${fieldName}.shift must be an object`);
    assertOptionalBoolean(value.shift.isEnabled, `${fieldName}.shift.isEnabled`);
    assertString(value.shift.character, `${fieldName}.shift.character`);
    assertOptionalBoolean(
      value.shift.changeOnCapsLock,
      `${fieldName}.shift.changeOnCapsLock`
    );
  }
  if (value.x !== undefined) assertNumber(value.x, `${fieldName}.x`);
  if (value.y !== undefined) assertNumber(value.y, `${fieldName}.y`);
  assertNumber(value.size, `${fieldName}.size`, 0, maxCanvasSize);
  assertString(value.color, `${fieldName}.color`);
  if (value.font !== undefined) assertString(value.font, `${fieldName}.font`);
}

/**
 * Asserts that a value is a keyboard, mouse or decoration layout item.
 */
function assertLayoutItem(
  value: unknown,
  fieldName: string
): asserts value is LayoutItemData {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertString(value.id, `${fieldName}.id`, maxIdLength);
  assertPayload(
    value.type === "key" || value.type === "mouse" || value.type === "decoration",
    `${fieldName}.type must be key, mouse or decoration`
  );
  assertNumber(value.width, `${fieldName}.width`, 1, maxCanvasSize);
  assertNumber(value.height, `${fieldName}.height`, 1, maxCanvasSize);
  assertNumber(value.x, `${fieldName}.x`);
  assertNumber(value.y, `${fieldName}.y`);
  assertNumber(value.rotation, `${fieldName}.rotation`, -360, 360);
  if (value.type === "decoration") {
    const allowed = ["id", "type", "x", "y", "width", "height", "rotation", "image", "name"];
    assertPayload(Object.keys(value).every(key => allowed.includes(key)), "飾りに未対応の設定があります。対応版で開いてください。");
    assertPayload(typeof value.image === "string" && imageIdPattern.test(value.image), "飾りの画像を選び直してください。");
    assertString(value.name, `${fieldName}.name`, 256);
    assertPayload(!!value.name.trim() && !!value.id.trim(), "飾りの名前か ID がありません。画像を選び直してください。");
    return;
  }
  assertOptionalBoolean(value.shadow, `${fieldName}.shadow`);

  if (value.type === "key") {
    assertStringArray(value.codeMap, `${fieldName}.codeMap`);
    assertKeyActivationMode(
      value.activationMode,
      `${fieldName}.activationMode`
    );
    assertKeyImages(value.images, `${fieldName}.images`);
    assertKeyAppearance(value.appearance, `${fieldName}.appearance`);
    assertOptionalText(value.text, `${fieldName}.text`);
    return;
  }

  assertButtonOverlays(value.buttonOverlays, `${fieldName}.buttonOverlays`);
  assertMouseRing(value.ring, `${fieldName}.ring`);
  assertMouseImages(value.images, `${fieldName}.images`);
}

/**
 * Asserts that a value is a complete layout.
 */
function assertLayoutData(
  value: unknown,
  fieldName: string
): asserts value is LayoutData {
  assertPayload(isRecord(value), `${fieldName} must be an object`);
  assertString(value.id, `${fieldName}.id`, maxIdLength);
  assertString(value.name, `${fieldName}.name`);
  assertNumber(value.width, `${fieldName}.width`, 1, maxCanvasSize);
  assertNumber(value.height, `${fieldName}.height`, 1, maxCanvasSize);
  assertBackground(value.background, `${fieldName}.background`);
  assertPayload(Array.isArray(value.keys), `${fieldName}.keys must be an array`);
  const ids = new Set<string>();
  value.keys.forEach((item, index) => {
    assertLayoutItem(item, `${fieldName}.keys[${index}]`);
    ids.add(item.id);
  });
  if (value.keys.some(item => item.type === "decoration")) {
    assertPayload(ids.size === value.keys.length, "レイヤー ID が重複しています。元のレイアウトを書き出し直してください。");
  }
}

/**
 * Adds item defaults that may be absent from older persisted layouts.
 */
function normalizeLayoutItemPayload(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;

  if (payload.type === "key") {
    return {
      ...payload,
      activationMode: payload.activationMode ?? defaultKeyActivationMode
    };
  }

  if (payload.type !== "mouse") return payload;
  if (
    payload.buttonOverlays !== undefined &&
    !isRecord(payload.buttonOverlays)
  ) {
    return payload;
  }

  const buttonOverlays = isRecord(payload.buttonOverlays)
    ? payload.buttonOverlays
    : {};
  const ring = isRecord(payload.ring)
    ? {
        ...payload.ring,
        speedSensitivity:
          payload.ring.speedSensitivity ?? defaultMouseSpeedSensitivity
      }
    : payload.ring;

  return {
    ...payload,
    ring,
    buttonOverlays: Object.fromEntries(
      mouseButtonNames.map((button) => [
        button,
        button in buttonOverlays
          ? buttonOverlays[button]
          : { default: "", active: "" }
      ])
    )
  };
}

/**
 * Adds default fields that may be absent from older persisted layouts.
 */
function normalizeLayoutPayload(payload: unknown): unknown {
  if (!isRecord(payload)) return payload;

  const background = isRecord(payload.background)
    ? {
        color: payload.background.color ?? defaultBackground.color,
        image: payload.background.image ?? defaultBackground.image
      }
    : defaultBackground;
  const keys = Array.isArray(payload.keys)
    ? payload.keys.map((item) => normalizeLayoutItemPayload(item))
    : payload.keys;

  return {
    ...payload,
    background,
    keys
  };
}

/**
 * Accepts only an explicit boolean for the error-reporting preference.
 */
export function parseErrorReportingEnabled(payload: unknown): boolean {
  if (typeof payload !== "boolean") {
    throw new Error("不具合の報告設定が正しくありません。もう一度切り替えてください。");
  }
  return payload;
}

/** Parses an IPC payload as app config data. */
export function parseConfigData(payload: unknown): ConfigData {
  assertPayload(isRecord(payload), "config must be an object");
  assertPayload(Array.isArray(payload.layouts), "config.layouts must be an array");
  assertPayload(Array.isArray(payload.images), "config.images must be an array");
  const layouts = payload.layouts.map((layout) => normalizeLayoutPayload(layout));

  layouts.forEach((layout, index) => {
    assertLayoutData(layout, `config.layouts[${index}]`);
  });
  payload.images.forEach((image, index) => {
    assertImageRecord(image, `config.images[${index}]`);
  });

  return {
    layouts: (layouts as LayoutData[]).map(normalizeValidatedKeyAppearances),
    images: payload.images as ConfigData["images"]
  };
}

/**
 * Parses an IPC payload as a layout.
 */
export function parseLayoutData(payload: unknown): LayoutData {
  const layout = normalizeLayoutPayload(payload);
  assertLayoutData(layout, "layout");
  return normalizeValidatedKeyAppearances(layout);
}

const normalizeValidatedKeyAppearances = (layout: LayoutData): LayoutData => ({
  ...layout,
  keys: layout.keys.map((item) => item.type === "key"
    ? { ...item, appearance: resolveKeyAppearance(item) }
    : item)
});

/**
 * Parses an IPC payload as a layout export request.
 */
export function parseLayoutExportInput(payload: unknown): LayoutExportInput {
  assertPayload(isRecord(payload), "layout export input must be an object");
  assertString(payload.layoutId, "layoutExport.layoutId", maxIdLength);
  return payload as LayoutExportInput;
}

/**
 * Parses an IPC payload as a layout import path request.
 */
export function parseLayoutImportPathInput(
  payload: unknown
): LayoutImportPathInput {
  assertPayload(isRecord(payload), "layout import path input must be an object");
  assertString(payload.path, "layoutImport.path");
  return payload as LayoutImportPathInput;
}

/**
 * Parses an IPC payload as a layout import archive request.
 */
export function parseLayoutImportArchiveInput(
  payload: unknown
): LayoutImportArchiveInput {
  assertPayload(isRecord(payload), "layout import archive input must be an object");
  assertString(payload.fileName, "layoutImport.fileName");

  const buffer = payload.buffer;
  const byteLength =
    buffer instanceof ArrayBuffer || ArrayBuffer.isView(buffer)
      ? buffer.byteLength
      : null;

  assertPayload(byteLength !== null, "layout import archive buffer is required");
  assertPayload(byteLength > 0, "layout import archive buffer must not be empty");
  assertPayload(
    byteLength <= maxImportArchiveBufferBytes,
    "layout import archive buffer exceeds the maximum size"
  );

  return payload as LayoutImportArchiveInput;
}

/**
 * Parses an IPC payload as a bounded string identifier.
 */
export function parseId(payload: unknown, fieldName = "id"): string {
  assertString(payload, fieldName, maxIdLength);
  return payload;
}

/**
 * Parses an IPC payload as image buffer save input.
 */
export function parseImageSaveBufferInput(
  payload: unknown
): ImageSaveBufferInput {
  assertPayload(isRecord(payload), "image input must be an object");

  const buffer = payload.buffer;
  const byteLength =
    buffer instanceof ArrayBuffer || ArrayBuffer.isView(buffer)
      ? buffer.byteLength
      : null;

  assertPayload(byteLength !== null, "image buffer is required");
  assertPayload(byteLength > 0, "image buffer must not be empty");
  assertPayload(
    byteLength <= maxImageBufferBytes,
    "image buffer exceeds the maximum size"
  );

  if (payload.label !== undefined) assertString(payload.label, "image.label", 256);
  return payload as ImageSaveBufferInput;
}

/**
 * Parses an IPC payload as visualizer start options.
 */
export function parseVisualizerStartOptions(
  payload: unknown
): VisualizerStartOptions {
  assertPayload(isRecord(payload), "visualizer options must be an object");
  assertString(payload.layoutId, "visualizer.layoutId", maxIdLength);
  assertPayload(isRecord(payload.size), "visualizer.size must be an object");
  assertNumber(payload.size.width, "visualizer.size.width", 1, maxCanvasSize);
  assertNumber(payload.size.height, "visualizer.size.height", 1, maxCanvasSize);
  assertPayload(
    Number.isInteger(payload.size.width) && Number.isInteger(payload.size.height),
    "visualizer size must use integer pixels"
  );

  return payload as VisualizerStartOptions;
}
