/** C03〜05、L01〜04。選択と位置が並べ替えや入力で意図せず変わらないことを比較する。 */
import test from "node:test";
import assert from "node:assert/strict";
import { nextTick, ref } from "vue";
import { gameLayout } from "../../../../main/fixtures/editorLayouts.ts";
import { useEditSelection } from "./useEditSelection.ts";
import { layerHints, movementKeys, selectItem, selectionBounds, shiftItems, snapOrigin } from "./selection.ts";
import { moveLayerItems } from "../../utils/layerOrder.ts";

test("L01: shift extends from the original anchor in either direction, missing IDs do nothing", () => {
  const items = gameLayout().keys;
  const single = selectItem(items, { ids: [] }, { itemId: "key-S", additive: false, range: false });
  const before = selectItem(items, single, { itemId: "key-W", additive: false, range: true });
  assert.deepEqual(before.ids, ["key-W", "key-A", "key-S"]);
  const after = selectItem(items, before, { itemId: "key-D", additive: false, range: true });
  assert.deepEqual(after.ids, ["key-S", "key-D"]);
  assert.deepEqual(selectItem(items, after, { itemId: "stale", additive: false, range: false }), after);
  assert.deepEqual(selectItem(items, after, { itemId: "key-S", additive: true, range: false }).ids, ["key-D"]);
});

test("C05/L04: the mouse and Space retain independent coordinates, even if hidden and reordered", async () => {
  const items = ref(gameLayout().keys);
  const state = useEditSelection(items);
  const space = items.value[5];
  space.y = 172;
  state.selectIds(["mouse-1"]);
  state.select({ itemId: space.id, additive: true, range: false });
  assert.equal(state.detail.value?.id, undefined);
  assert.deepEqual(selectionBounds(state.selectedItems.value), { x: 496, y: 72, width: 392, height: 180 });
  state.hiddenItemIds.value = [space.id];
  state.detailId.value = "mouse-1";
  items.value = moveLayerItems(items.value, ["mouse-1"], "key-W", "after");
  await nextTick();
  assert.equal(state.detail.value?.id, "mouse-1");
  assert.deepEqual(state.activeKeyIndexes.value, [0, 6]);
  assert.equal(space.y, 172);
  assert.deepEqual(state.hiddenItemIds.value, [space.id]);
  items.value = items.value.filter(item => item !== space);
  await nextTick();
  assert.deepEqual(state.selectedItemIds.value, ["mouse-1"]);
  assert.deepEqual(state.hiddenItemIds.value, []);
});

test("L04: selecting one detail keeps four selected, adding a duplicate disables the WASD shortcut", () => {
  const items = ref(gameLayout().keys);
  const state = useEditSelection(items);
  const ids = movementKeys(items.value);
  assert.equal(ids.length, 4);
  state.selectIds(ids);
  for (const id of ids) {
    state.detailId.value = id;
    assert.equal(state.detail.value?.id, id);
    assert.deepEqual(state.selectedItemIds.value, ids);
  }
  items.value.push({ ...items.value[0], id: "second-w" });
  assert.deepEqual(movementKeys(items.value), []);
});

test("C04/C07: rotation uses the center, group movement stops together at either limit", () => {
  const rotated = { x: 0, y: 0, width: 100, height: 20, rotation: 90 };
  assert.deepEqual(selectionBounds([rotated]), { x: 40, y: -40, width: 20, height: 100 });
  const items = [rotated, { ...rotated, x: 4092 }];
  assert.ok(shiftItems(items, "x", 10));
  assert.deepEqual(items.map(item => item.x), [4, 4096]);
  assert.ok(!shiftItems(items, "x", 1));
  assert.ok(shiftItems(items, "x", -9000));
  assert.deepEqual(items.map(item => item.x), [-4096, -4]);
});

test("C04: a four-pixel snap threshold scales with zoom once", () => {
  const box = { x: 103, y: 114, width: 80, height: 100 };
  const guides = { x: [100, 145], y: [168, 110] };
  assert.deepEqual(snapOrigin(box, guides, 4 / 2), { dx: 2, dy: 0, lines: { x: 145 } });
  assert.deepEqual(snapOrigin(box, guides, 4 / 0.5), { dx: 2, dy: -4, lines: { x: 145, y: 110 } });
});

test("L01: duplicate input names and identical positions have distinct row hints", () => {
  const base = gameLayout().keys[4];
  const twins = [base, { ...base, x: 740, id: "second" }];
  const hints = layerHints(twins);
  assert.match(hints.get("second")!, /740/);
  twins[1].x = base.x;
  assert.equal(new Set(layerHints(twins).values()).size, 2);
});
