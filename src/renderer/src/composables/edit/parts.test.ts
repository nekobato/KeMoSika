/** N06〜08。記録・追加・整列による書き換えを履歴の単位で調べる。 */
import test from "node:test";
import assert from "node:assert/strict";
import type { KeyboardKeyData } from "@shared/types";
import { gameLayout } from "../../../../main/fixtures/editorLayouts.ts";
import { keyPresets, styledKey } from "../../../../shared/keyStyles.ts";
import { createKeySet, matchingCap, namedKey, placeBeside } from "./parts.ts";
import { bindCodes, consumeRecordingEvent, pressCode } from "./keySettings.ts";
import { selectionBounds } from "./selection.ts";
import { arrange, alignmentLine } from "./alignment.ts";
import { useEditSession } from "./useEditSession.ts";
import { getActiveKeyboardCodes, isKeyboardKeyActive } from "../../utils/keyActivation.ts";

const point = { x: 480, y: 160 };
let count = 0;
/** 本体と同じく設定・IDともに呼び出しごとに独立させる。 */
const fresh = (): KeyboardKeyData => ({
  ...gameLayout().keys[0] as KeyboardKeyData, id: "added-" + ++count
});

test("N06: repeat and editor shortcut keys cannot trigger edit actions during capture", () => {
  for (const code of ["Delete", "Backspace", "KeyZ", "ArrowRight"]) {
    let stopped = false;
    let cancelled = false;
    consumeRecordingEvent({ stopImmediatePropagation: () => { stopped = true; }, preventDefault: () => { cancelled = true; } });
    assert.ok(stopped && cancelled);
    const event = { code, repeat: false, isComposing: false, metaKey: code === "KeyZ" };
    const down = pressCode({ held: [], codes: [] }, event);
    assert.ok(down.codes.length);
    assert.equal(pressCode(down, { ...event, repeat: true }), down);
  }
});

test("N06: named chord is separate from the original Shift and Space keys", () => {
  const original = gameLayout();
  const binding = bindCodes({ codeMap: [] }, 0, ["shift", "Space"]);
  assert.ok(binding);
  const jump = namedKey(fresh(), point, binding, "大ジャンプ");
  binding.codeMap.pop();
  assert.equal(jump.text?.normalCharacter, "大ジャンプ");
  assert.equal(jump.activationMode, "all");
  for (const keys of [[], ["ShiftLeft"], ["Space"], ["ShiftRight", "Space"]]) {
    const active = getActiveKeyboardCodes(keys, { capsLock: false, numLock: false, scrollLock: false });
    assert.equal(isKeyboardKeyActive(jump.codeMap, active, jump.activationMode), keys.length === 2);
    assert.equal(isKeyboardKeyActive(["shift"], active), keys.some(key => key.startsWith("Shift")));
    assert.equal(isKeyboardKeyActive(["Space"], active), keys.includes("Space"));
  }
  assert.deepEqual(original, gameLayout());
});

test("N07: unique IDs, unshared keycaps and consistent relative positioning at the limit", () => {
  const wasd = createKeySet("wasd", point, fresh);
  const arrows = createKeySet("arrows", { x: 4500, y: 4500 }, fresh);
  const space = createKeySet("space", point, fresh);
  assert.equal(new Set([...wasd, ...arrows, ...space].map(key => key.id)).size, 9);
  assert.deepEqual(wasd.map(item => item.codeMap[0]), ["W", "A", "S", "D"]);
  assert.deepEqual(arrows.map(item => item.codeMap[0]), ["up", "left", "down", "right"]);
  assert.deepEqual(arrows.map(item => item.text?.normalCharacter), ["↑", "←", "↓", "→"]);
  assert.deepEqual(wasd.map(item => [item.x, item.y]), [[440, 74], [348, 166], [440, 166], [532, 166]]);
  assert.deepEqual(selectionBounds(arrows), { x: 3912, y: 4004, width: 264, height: 172 });
  assert.equal(space[0].width, 224);
  assert.equal(space[0].codeMap[0], "Space");
  wasd[0].images.keyDefault = "changed";
  assert.equal(wasd[1].images.keyDefault, "");
});

test("N07/N08: one undo per set and per spacing action, W stays in place", async () => {
  const layout = gameLayout();
  const session = useEditSession(async () => {});
  session.begin(layout);
  const wasd = createKeySet("wasd", point, fresh);
  layout.keys.push(...wasd);
  assert.ok(session.commit(layout));
  const before = structuredClone(layout);
  const row = alignmentLine(wasd, "x");
  const updates = arrange(row, "x", "start", 24);
  assert.deepEqual(updates?.map(entry => entry.value), [348, 452, 556]);
  for (const entry of updates!) wasd.find(item => item.id === entry.id)!.x = entry.value;
  assert.deepEqual(wasd[0], before.keys[7]);
  assert.ok(session.commit(layout));
  assert.deepEqual(session.restore("undo"), before);
  assert.deepEqual(session.restore("undo"), gameLayout());
  assert.equal(session.restore("undo"), undefined);
  await session.flush();
});

test("N08: vertical line, visual edge spacing, center and end anchors with rotated keys", () => {
  const [w, a, s, d] = gameLayout().keys;
  const column = alignmentLine([a, s, d, w], "y");
  assert.deepEqual(arrange(column, "y", "start", 16), [{ id: w.id, value: 72 }, { id: s.id, value: 168 }]);
  a.width = 104;
  s.rotation = 45;
  const row = alignmentLine([d, a, s, w], "x");
  const result = arrange(row, "x", "start", 12);
  assert.ok(result);
  const boxes = [a, s, d].map((item, index) => selectionBounds([{ ...item, x: result[index].value }]));
  assert.equal(boxes[0].x, a.x);
  for (let i = 1; i < boxes.length; i++) {
    assert.ok(Math.abs(boxes[i].x - boxes[i - 1].x - boxes[i - 1].width - 12) <= 0.001);
  }
  assert.equal(arrange(row, "x", "end", 24)?.[2]?.value, d.x);
  const center = arrange(row, "x", "center", 24)!;
  assert.ok(Math.abs(center[0].value + center[2].value - a.x - d.x) <= 0.001);
});

test("N08: no proposal for missing, coincident or ambiguous rows and overflow", () => {
  const [w, a, s, d] = gameLayout().keys;
  for (const group of [[a], [a, { ...s, x: a.x }], [w, a], [w, { ...d, y: w.y }, a, s]]) {
    assert.equal(arrange(alignmentLine(group, "x"), "x", "start", 12), undefined);
  }
  for (const gap of [4096, -1, NaN]) assert.equal(arrange(alignmentLine([a, s, d], "x"), "x", "start", gap), undefined);
});

test("N06/N07: use the space above the matching preset when visible, never move existing keys", () => {
  const { keys, width, height } = gameLayout();
  keys[5] = styledKey(keys[5] as KeyboardKeyData, keyPresets[1]);
  const original = structuredClone(keys);
  const input = namedKey(fresh(), point, { codeMap: ["shift", "Space"], activationMode: "all" }, "大ジャンプ");
  const { key } = matchingCap(input, keys);
  assert.deepEqual(key.images, keys[5].images);
  assert.equal(key.text?.normalCharacter, "大ジャンプ");
  const [placed] = placeBeside([key], keys, { x: 0, y: 0, width, height });
  assert.deepEqual([placed.x, placed.y, placed.width], [496, 72, 224]);
  assert.deepEqual(placeBeside([key], keys, { x: 250, y: 132, width: 460, height: 100 }), [key]);
  const set = createKeySet("wasd", point, fresh);
  const right = placeBeside(set, keys.slice(0, 4), { x: 0, y: 0, width, height });
  assert.equal(selectionBounds(right).x, 496);
  assert.equal(selectionBounds(right).y, 72);
  assert.deepEqual(keys, original);
});
