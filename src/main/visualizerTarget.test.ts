/** D03・N10。別窓の更新が、別のレイアウトや非表示中の窓へ流れないことを確認する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { createVisualizerTarget } from "./visualizerTarget.ts";
import { gameLayout, emptyLayout } from "./fixtures/editorLayouts.ts";

test("D03: send the active saved layout without restarting or resizing on every key change", () => {
  const target = createVisualizerTarget();
  const layout = gameLayout();
  const other = emptyLayout();
  const options = { layoutId: layout.id, size: { width: 100, height: 100 } };
  assert.equal(target.saved(layout), undefined);
  const start = target.begin(options, [other, layout]);
  assert.equal(start.layout, layout);
  assert.deepEqual(start.size, { width: layout.width, height: layout.height });
  assert.equal(target.saved(other), undefined);
  const next = structuredClone(layout);
  const key = next.keys[5];
  assert.ok(key.type === "key" && key.text);
  key.text.normalCharacter = "回避";
  assert.deepEqual(target.saved(next), { layout: next, resize: false });
  next.height = 480;
  assert.equal(target.saved(next)?.resize, true);
  assert.equal(target.saved(next)?.resize, false);
  target.stop();
  assert.equal(target.saved(layout), undefined);
  assert.equal(target.begin(options, [other, next]).layout, next);
});

test("D03: an editor save cannot replace a built-in selection or a newly selected layout", () => {
  const target = createVisualizerTarget();
  const a = gameLayout();
  const b = emptyLayout();
  const size = { width: 900, height: 300 };
  target.begin({ layoutId: a.id, size }, [a, b]);
  target.begin({ layoutId: b.id, size }, [a, b]);
  assert.equal(target.saved(a), undefined);
  assert.equal(target.saved(b)?.layout, b);
  assert.deepEqual(target.begin({ layoutId: "builtin", size }, [a, b]), { layoutId: "builtin", size, layout: undefined });
  assert.equal(target.saved(b), undefined);
});
