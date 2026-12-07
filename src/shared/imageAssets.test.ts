import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_KEY_IMAGES,
  getStoredImageSource,
  resolveKeyboardKeyImages
} from "./imageAssets.ts";

test("image-free legacy keys receive replaceable normal and pressed images", () => {
  const images = { keyDefault: "", keyActive: "", keyLocked: "" };
  assert.deepEqual(resolveKeyboardKeyImages(images), DEFAULT_KEY_IMAGES);
  assert.equal(images.keyDefault, "");
});

test("keeps every explicitly configured key image", () => {
  const images = { keyDefault: "custom", keyActive: "pressed", keyLocked: "lock" };
  assert.deepEqual(resolveKeyboardKeyImages(images), images);
});

test("does not add a generic pressed skin over a custom normal image", () => {
  assert.equal(resolveKeyboardKeyImages({
    keyDefault: "custom", keyActive: "", keyLocked: ""
  }).keyActive, "");
});

test("retains a custom pressed image when supplying a missing normal image", () => {
  assert.deepEqual(resolveKeyboardKeyImages({
    keyDefault: "", keyActive: "custom", keyLocked: ""
  }), { ...DEFAULT_KEY_IMAGES, keyActive: "custom" });
});

test("image references are format independent and cannot form external URLs", () => {
  assert.equal(getStoredImageSource("default_key_normal"), "media://images/default_key_normal");
  for (const id of ["", "../secret", "a/b", 'a")', "https://example.com/image", "x".repeat(129)]) {
    assert.equal(getStoredImageSource(id), "");
  }
});
