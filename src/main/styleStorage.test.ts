/** 旧版の一括保存前後のマイスタイルの画像保護。 */
import assert from "node:assert/strict";
import test from "node:test";
import { keyPresets } from "../shared/keyStyles.ts";
import { joinImages, styleFile } from "./styleStorage.ts";

test("N05/D02: an older import replacing the plain index cannot drop or duplicate style images", () => {
  const style = keyPresets[1];
  const files = Object.values(style.images).map(id => ({ id, fileName: id + ".png" }));
  const extra = { id: "personal", fileName: "personal.svg" };
  const initial = [...files, extra];
  const saved = styleFile([style, { ...style, id: "copy", name: "青空 2" }], initial);
  assert.deepEqual(saved.images, files);
  assert.deepEqual(saved.keyStyles[0], style);
  assert.notEqual(saved.keyStyles[0].images, style.images);
  assert.deepEqual(joinImages(initial, saved.images), initial);
  const imported = { id: "fresh", fileName: "fresh.png" };
  assert.deepEqual(joinImages([extra, imported], saved.images), [extra, imported, ...files]);
  assert.deepEqual(joinImages([files[1], extra], saved.images), [files[1], extra, files[0]]);
  assert.deepEqual(initial, [...files, extra]);
});

test("N05: do not reassign a protected ID to a different file or accept an invalid style", () => {
  const style = keyPresets[2];
  const id = style.images.keyDefault;
  assert.throws(() => joinImages([{ id, fileName: "other.svg" }], [{ id, fileName: id + ".png" }]), /マイスタイル/);
  assert.throws(() => styleFile([{ ...style, color: "invalid" }], []));
});

test("N05: refuse malformed or ambiguous saved styles before replacing the library", () => {
  const style = keyPresets[1];
  const files = Object.values(style.images).map(id => ({ id, fileName: id + ".png" }));
  assert.throws(() => styleFile([{ ...style, appearance: { type: "standard" } }], files));
  assert.throws(() => styleFile([style, { ...style, name: "別名" }], files));
  assert.throws(() => styleFile([style, { ...style, id: "duplicate" }], files));
  assert.throws(() => styleFile([style], files.slice(0, 1)));
  assert.throws(() => styleFile([style], [files[0], files[0]]));
  assert.throws(() => styleFile([style], [files[0], { ...files[1], fileName: "../missing.png" }]));
  const linked = { ...style, images: { ...style.images, keyActive: style.images.keyDefault } };
  assert.deepEqual(styleFile([linked], files).images, [files[0]]);
});
