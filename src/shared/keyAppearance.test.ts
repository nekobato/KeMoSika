import assert from "node:assert/strict";
import test from "node:test";
import type { KeyboardKeyData } from "./types";
import {
  clampNineSliceInsets,
  draggedInset,
  createNineSliceStyle,
  keyLabelStyle,
  normalizeKeyboardKeyAppearance,
  replaceKeyImage,
  resolveKeyAppearance,
  resolveKeySurface
} from "./keyAppearance.ts";

const key: KeyboardKeyData = {
  id: "key", type: "key", codeMap: ["A"], x: 0, y: 0,
  width: 240, height: 48, rotation: 0,
  images: { keyDefault: "", keyActive: "", keyLocked: "" }
};
const insets = { top: 8, right: 16, bottom: 8, left: 16 };

test("default labels contrast with CSS and image pressed surfaces, including aliases", () => {
  const color = "#71D4FE";
  const skin = normalizeKeyboardKeyAppearance({ ...key, appearance: { type: "image" } });
  const pressed = resolveKeySurface(skin, true).imageId;
  assert.equal(pressed, "default_key_pressed");
  assert.deepEqual(keyLabelStyle(color, false, pressed), { color });
  assert.deepEqual(keyLabelStyle(color, true, pressed), { color: "#17252d" });
  assert.deepEqual(keyLabelStyle(" #71d4fe ", true, ""), { color: "#17252d" });
  assert.deepEqual(keyLabelStyle("#123456", true, pressed), { color: "#123456" });
  const alias = keyLabelStyle(color, true, "a2");
  assert.equal(alias.color, color);
  assert.match(alias.textShadow ?? "", /#17252d/);
});

test("legacy defaults use CSS while custom skins keep image rendering", () => {
  for (const images of [key.images, { keyDefault: "key_default", keyActive: "key_active", keyLocked: "" }]) {
    assert.equal(resolveKeyAppearance({ images }).type, "standard");
  }
  assert.equal(resolveKeyAppearance({ images: { ...key.images, keyActive: "custom" } }).type, "image");
  const explicit = { ...key, appearance: { type: "image" as const } };
  assert.equal(resolveKeyAppearance(explicit).type, "image");
  assert.equal(normalizeKeyboardKeyAppearance(key).images.keyDefault, "");
});

test("pressed fallback inherits the normal skin's slicing", () => {
  const skin: KeyboardKeyData = {
    ...key, images: { ...key.images, keyDefault: "custom" },
    appearance: { type: "image", nineSlice: { keyDefault: insets } }
  };
  assert.deepEqual(resolveKeySurface(skin, true), { imageId: "custom", nineSlice: insets });
  assert.equal(resolveKeySurface({ ...skin, appearance: { ...skin.appearance!, type: "standard" } }, true).imageId, "");
  const pressed = { ...skin, images: { ...skin.images, keyActive: "pressed" } };
  assert.deepEqual(resolveKeySurface(pressed, true), { imageId: "pressed", nineSlice: undefined });
});

test("replacing one state's image preserves the other state's slicing and the source key", () => {
  const original: KeyboardKeyData = {
    ...key, appearance: { type: "image", nineSlice: { keyDefault: insets, keyActive: insets } }
  };
  const next = replaceKeyImage(original, "keyDefault", "new-image");
  assert.equal(next.appearance?.nineSlice?.keyDefault, undefined);
  assert.deepEqual(next.appearance?.nineSlice?.keyActive, insets);
  assert.deepEqual(original.appearance?.nineSlice?.keyDefault, insets);
});

test("source slices remain bounded with a center for narrow or malformed dimensions", () => {
  assert.deepEqual(clampNineSliceInsets(insets, { width: 17, height: 9 }), { top: 4, right: 8, bottom: 4, left: 8 });
  assert.deepEqual(clampNineSliceInsets(insets, { width: 1, height: 1 }), { top: 0, right: 0, bottom: 0, left: 0 });
  const safe = clampNineSliceInsets({ top: NaN, right: -1, bottom: Infinity, left: 0 }, { width: 32, height: 32 });
  assert.deepEqual(safe, { top: 0, right: 0, bottom: 0, left: 0 });
});

test("uses source percentages for SVG/PNG slices and fixed destination corner widths", () => {
  assert.deepEqual(createNineSliceStyle("skin", insets, { width: 64, height: 32 }), {
    borderImageSource: 'url("media://images/skin")',
    borderImageSlice: "25% 25% 25% 25% fill",
    borderImageWidth: "8px 16px 8px 16px",
    borderImageRepeat: "stretch"
  });
  assert.deepEqual(createNineSliceStyle("../external", insets, { width: 64, height: 32 }), {});
  assert.deepEqual(createNineSliceStyle("skin", insets, { width: 0, height: 32 }), {});
});

test("N04: guide displacement uses original pixels and leaves one center pixel", () => {
  const image = { width: 48, height: 32 };
  const shown = { width: 192, height: 128 };
  const original = { top: 8, bottom: 8, left: 12, right: 12 };
  assert.equal(draggedInset(image, shown, original, "left", 32, 0), 20);
  assert.equal(draggedInset(image, shown, original, "right", 32, 0), 4);
  assert.equal(draggedInset(image, shown, original, "bottom", 0, -24), 14);
  assert.equal(draggedInset(image, shown, original, "top", 0, 320), 23);
  assert.equal(draggedInset(image, shown, original, "right", -500, 0), 35);
  assert.equal(draggedInset(image, shown, original, "left", -500, 0), 0);
  assert.equal(draggedInset(image, shown, original, "top", 2, 6), 10);
  assert.deepEqual(original, { top: 8, bottom: 8, left: 12, right: 12 });
});
