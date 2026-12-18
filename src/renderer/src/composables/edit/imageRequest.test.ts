/** I02、S01〜S04、M01〜M04 同一画像、別対象、別用途を識別する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { gameLayout } from "../../../../main/fixtures/editorLayouts.ts";
import { assetLabels, captureImageRequest, matchesImageRequest, withImage } from "./imageRequest.ts";
import { initialInsets, insetLimit, resolveKeySurface } from "../../../../shared/keyAppearance.ts";

test("I01: files with the same original name stay distinguishable by ID", () => {
  const images = ["one", "two", "three"].map(id => ({ id, fileName: id + ".png", label: "キー" }));
  assert.deepEqual([...assetLabels(images).values()], ["キー", "キー (2)", "キー (3)"]);
  assert.equal(images[2].label, "キー");
});

test("I02: reject delayed responses after item, layout or image changes", () => {
  const layout = gameLayout();
  const key = layout.keys[0];
  const target = captureImageRequest(layout, key, "keyDefault");
  assert.ok(target && key.type === "key");
  assert.ok(matchesImageRequest(target, layout, key));
  assert.ok(!matchesImageRequest(target, { ...layout, id: "elsewhere" }, key));
  assert.ok(!matchesImageRequest(target, layout, layout.keys[1]));
  assert.ok(!matchesImageRequest(target, { ...layout, keys: [] }, key));
  assert.equal(captureImageRequest(layout, key, "ring"), undefined);
  key.images.keyDefault = "another";
  assert.ok(!matchesImageRequest(target, layout, key));
  const background = captureImageRequest(layout, undefined, "background");
  assert.ok(background && matchesImageRequest(background, layout));
});

test("S01-S04: reselecting an image preserves both edges, clearing pressed inherits the normal image", () => {
  const key = gameLayout().keys[0];
  assert.equal(key.type, "key");
  key.images = { keyDefault: "normal", keyActive: "down", keyLocked: "" };
  const normal = initialInsets({ width: 16, height: 64 });
  const down = initialInsets({ width: 48, height: 48 });
  key.appearance = { type: "image", nineSlice: { keyDefault: normal, keyActive: down } };
  assert.equal(withImage(key, "keyActive", "down"), key);
  assert.equal(insetLimit({ width: 16, height: 64 }, normal, "right"), 11);
  const changed = withImage(key, "keyActive", "");
  assert.equal(changed.type, "key");
  assert.deepEqual(resolveKeySurface(changed, true), { imageId: "normal", nineSlice: normal });
  assert.equal(changed.appearance?.nineSlice?.keyActive, undefined);
  assert.deepEqual(key.appearance.nineSlice?.keyActive, down);
});

test("M01–04: five independent button overlays, ring, pointer, body and original geometry", () => {
  const layout = gameLayout();
  const mouse = layout.keys.find(item => item.type === "mouse");
  assert.ok(mouse);
  let current = mouse;
  for (const slot of ["mouseDefault", "pointer", "ring", "leftActive", "middleActive", "x1Active", "x2Active", "rightActive"] as const) {
    const next = withImage(current, slot, slot);
    assert.equal(next.type, "mouse");
    assert.equal(captureImageRequest(layout, next, slot)?.original, slot);
    current = next;
  }
  assert.deepEqual(current.ring.images, { ring: "ring", pointer: "pointer" });
  assert.equal(current.images.mouseDefault, "mouseDefault");
  for (const name of ["left", "right", "middle", "x1", "x2"] as const) {
    assert.equal(current.buttonOverlays[name].active, name + "Active");
    assert.equal(mouse.buttonOverlays[name].active, "");
  }
  assert.equal(current.x, mouse.x);
  assert.equal(current.width, mouse.width);
});
