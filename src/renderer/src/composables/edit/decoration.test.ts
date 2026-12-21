/** N11。配置と置換、一括変更からの除外、履歴を検証する。 */
import test from "node:test";
import assert from "node:assert/strict";
import { decoratedLayout, emptyLayout, sampleDecoration } from "../../../../main/fixtures/editorLayouts.ts";
import { keyPresets } from "../../../../shared/keyStyles.ts";
import { DECORATION_IMAGES } from "../../../../shared/imageAssets.ts";
import { createDecoration, decorationOrder, moveDecoration, trayImages } from "./decoration.ts";
import { captureImageRequest, matchesImageRequest, withImage } from "./imageRequest.ts";
import { createItemClipboard } from "./itemClipboard.ts";
import { layerHints } from "./selection.ts";
import { canStyle, startTrial, tryStyle } from "./styleTrial.ts";
import { useEditSession } from "./useEditSession.ts";

test("N11: tray placement preserves aspect and a click or drop leaves the complete image on screen", () => {
  const layout = emptyLayout();
  const image = { id: "personal", fileName: "personal.png", label: "花" };
  const [sleep, cloud, star] = DECORATION_IMAGES;
  const initial = [star, image, sleep, cloud];
  assert.deepEqual(trayImages(initial), [sleep, cloud, star, image]);
  assert.equal(initial[0].id, star.id);
  assert.deepEqual(createDecoration(layout, sleep, { width: 1344, height: 1170 }, { x: 608, y: 147 }, "id"),
    { ...sampleDecoration(), id: "id", image: sleep.id });
  const art = createDecoration(layout, image, { width: 1024, height: 1024 }, { x: 900, y: -10 }, "custom-id");
  assert.deepEqual(art, { type: "decoration", name: "花", id: "custom-id", image: "personal",
    width: 400, height: 400, x: 400, y: 0, rotation: 0 });
});

test("N11/L02: move just the decoration above and below Space, preserving all unrelated ordering", () => {
  const { keys } = decoratedLayout();
  const item = keys[keys.length - 2];
  assert.ok(item?.type === "decoration");
  const before = keys.map(row => row.id);
  const order = decorationOrder(keys, item);
  assert.equal(order.front, undefined);
  assert.equal(order.label, "キーの前面");
  assert.equal(order.back, "key-space");
  const back = moveDecoration(keys, item, "back");
  assert.deepEqual(back.slice(-3), [item.id, "key-space", "mouse-1"]);
  const next = back.map(id => keys.find(entry => entry.id === id)!);
  assert.equal(decorationOrder(next, item).label, "キーの背面");
  assert.deepEqual(moveDecoration(next, item, "front"), before);
  assert.deepEqual(moveDecoration(next, item, "back"), back);
  assert.deepEqual(keys.map(row => row.id), before);
  assert.equal(decorationOrder([item], item).label, "画像のみ");
  const loose = { ...item, x: 800, y: 0 };
  assert.deepEqual(moveDecoration([keys[0], loose], loose, "back"), [item.id, keys[0].id]);
});

test("N11/I02/N02: replacing one image preserves geometry and order, style and stale requests cannot affect it", () => {
  const layout = decoratedLayout();
  const item = layout.keys[0];
  assert.ok(item.type === "decoration");
  const request = captureImageRequest(layout, item, "decoration");
  assert.ok(request && !request.reset);
  assert.equal(matchesImageRequest(request, layout, layout.keys[layout.keys.length - 2]), false);
  assert.equal(matchesImageRequest(request, emptyLayout(), item), false);
  assert.equal(captureImageRequest(layout, item, "pointer"), undefined);
  assert.equal(withImage(item, "keyDefault", "wrong"), item);
  const replaced = withImage(item, "decoration", "new", "星");
  assert.deepEqual(replaced, { ...item, image: "new", name: "星" });
  assert.equal(matchesImageRequest(request, layout, replaced), false);
  const targets = startTrial(layout, [item.id], item.id, []);
  assert.equal(canStyle(targets, layout), false);
  const all = startTrial(layout, [], undefined, [item.id]);
  assert.equal(all.all.length, 6);
  assert.equal(all.hidden, 0);
  const changed = tryStyle(layout, all, keyPresets[1]);
  assert.equal(changed?.[0], item);
  assert.equal(changed?.[layout.keys.length - 2], layout.keys[layout.keys.length - 2]);
  assert.equal(layerHints(layout.keys).get(item.id), "画像 · 248, 100");
});

test("N11/C08: clone and remove a decoration without touching the source, then undo each operation", async () => {
  const original = decoratedLayout();
  const layout = structuredClone(original);
  const saves: number[] = [];
  const session = useEditSession(async data => { saves.push(data.keys.length); });
  session.begin(layout);
  const clipboard = createItemClipboard({ createId: type => type + "-copy" });
  clipboard.copy([layout.keys[0]]);
  const [copy] = clipboard.paste();
  assert.deepEqual(copy, { ...layout.keys[0], id: "decoration-copy", x: 264, y: 116 });
  layout.keys.push(copy);
  assert.ok(session.commit(layout));
  await session.flush();
  const withCopy = structuredClone(layout);
  layout.keys.pop();
  assert.ok(session.commit(layout));
  await session.flush();
  assert.deepEqual(session.restore("undo"), withCopy);
  await session.flush();
  assert.deepEqual(session.restore("undo"), original);
  await session.flush();
  assert.equal(session.canUndo.value, false);
  assert.deepEqual(saves, [10, 9, 10, 9]);
});
