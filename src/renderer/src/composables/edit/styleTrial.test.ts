/** N02・N03 適用前のデータと画像、フレーム、履歴の範囲を比較する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { gameLayout } from "../../../../main/fixtures/editorLayouts.ts";
import { initialStyleColor, keyPresets, styledKey, styleInsets } from "../../../../shared/keyStyles.ts";
import { resolveKeySurface } from "../../../../shared/keyAppearance.ts";
import { startTrial, canStyle, tryStyle } from "./styleTrial.ts";
import { useEditSession } from "./useEditSession.ts";
import type { LayoutData } from "@shared/types";

test("N04: draft and saved auto images use the same guides until the pressed side is adjusted", () => {
  const normal = { top: 12, right: 12, bottom: 12, left: 17 };
  const draft = { keyDefault: normal };
  const preview = styleInsets(draft, true);
  assert.deepEqual(preview.keyActive, normal);
  assert.notEqual(preview.keyActive, normal);
  assert.equal("keyActive" in draft, false);
  assert.equal(styleInsets(draft, false).keyActive, undefined);
  const adjusted = { ...draft, keyActive: { ...normal, left: 18 } };
  assert.equal(styleInsets({ ...adjusted, keyDefault: { ...normal, left: 22 } }, true).keyActive?.left, 18);
  assert.equal(initialStyleColor("default_key_normal"), "#71D4FE");
  assert.equal(initialStyleColor(keyPresets[2].images.keyDefault), keyPresets[2].color);
  assert.equal(initialStyleColor("user-image"), "#173556");
});

test("N02: captured scope is all, WASD, W, one key in a mixed selection, or empty", () => {
  const layout = gameLayout();
  const ids = layout.keys.map(item => item.id);
  const [w, a, s, d, shift, space, mouse] = ids;
  const all = startTrial(layout, [], undefined, [shift, mouse]);
  assert.deepEqual(all.all, [w, a, s, d, shift, space]);
  assert.equal(all.hidden, 1);
  const four = startTrial(layout, [w, a, s, d], undefined, []);
  const individual = startTrial(layout, [w, a, s, d], w, []);
  assert.equal(four.scope, "selection");
  assert.deepEqual(four.selection, [w, a, s, d]);
  assert.equal(individual.scope, "single");
  assert.deepEqual(individual.single, [w]);
  assert.deepEqual(individual.selection, four.selection);
  assert.deepEqual(startTrial(layout, [space, mouse], undefined, []).selection, [space]);
  assert.equal(canStyle(startTrial(layout, [mouse], mouse, []), layout), false);
  assert.equal(canStyle(startTrial(layout, [space, mouse], mouse, []), layout), false);
  assert.equal(canStyle(four, { ...layout, keys: layout.keys.slice(1) }), false);
  assert.equal(canStyle(four, { ...layout, id: "wrong" }), false);
  assert.equal(tryStyle({ ...layout, keys: [] }, four, keyPresets[1]), undefined);
  layout.keys[0].x++;
  assert.equal(canStyle(four, layout), false);
});

test("N02: previews write nothing, one confirmation saves once, undo restores the exact individual styles", async () => {
  const layout = gameLayout();
  const saved: LayoutData[] = [];
  const session = useEditSession(async value => { saved.push(value); });
  session.begin(layout);
  const all = startTrial(layout, [], undefined, []);
  const sky = tryStyle(layout, all, keyPresets[1]);
  assert.ok(sky);
  assert.deepEqual(saved, []);
  assert.equal(session.canUndo.value, false);
  assert.ok(session.commit({ ...layout, keys: sky }));
  await session.flush();
  assert.equal(saved.length, 1);
  const next = saved[0];
  const wasd = startTrial(next, sky.slice(0, 4).map(item => item.id), undefined, []);
  const night = tryStyle(next, wasd, keyPresets[2]);
  assert.ok(night);
  assert.deepEqual(night.slice(4), sky.slice(4));
  assert.ok(session.commit({ ...layout, keys: night }));
  await session.flush();
  assert.equal(saved.length, 2);
  assert.deepEqual(session.restore("undo"), next);
  assert.deepEqual(session.restore("undo"), layout);
  await session.flush();
});

test("N03: only image refs, edges, rendering mode and label colors change", () => {
  const key = gameLayout().keys[0];
  assert.ok(key.type === "key" && key.text);
  key.text.font = "Menlo";
  key.text.x = -7;
  key.text.shift = { isEnabled: true, character: "w", changeOnCapsLock: true };
  key.images.keyLocked = "legacy";
  key.activationMode = "all";
  key.rotation = 20;
  const source = JSON.stringify(key);
  for (const style of keyPresets) {
    const changed = styledKey(key, style);
    assert.deepEqual(changed, {
      ...key, appearance: style.appearance, images: { ...key.images, ...style.images },
      text: { ...key.text, color: style.color }
    });
    assert.equal(styledKey({ ...key, text: undefined }, style).text, undefined);
    if (changed.appearance?.nineSlice?.keyDefault) {
      const edges = changed.appearance.nineSlice.keyDefault;
      edges.top++;
      assert.notEqual(edges.top, style.appearance.nineSlice?.keyDefault?.top);
    }
  }
  assert.equal(JSON.stringify(key), source);
});

test("N03: all preset states render without user images and leave a stretchable center", () => {
  const key = gameLayout().keys[0];
  assert.equal(key.type, "key");
  for (const style of keyPresets) {
    const styled = styledKey(key, style);
    for (const down of [false, true]) {
      const state = resolveKeySurface(styled, down);
      if (style.id === "simple") {
        assert.equal(state.imageId, "");
        continue;
      }
      const png = readFileSync("resources/default-images/" + state.imageId + ".png");
      assert.equal(png.readUInt32BE(16), 80);
      assert.equal(png.readUInt32BE(20), 80);
      assert.equal(png[25], 6);
      const edges = state.nineSlice;
      assert.ok(edges && edges.left + edges.right < 80 && edges.top + edges.bottom < 80);
    }
  }
});
