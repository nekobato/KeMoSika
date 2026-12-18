/** P0 の比較データが表す挙動を固定する。 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { emptyLayout, gameLayout, layeredLayout } from "./fixtures/editorLayouts.ts";
import { parseLayoutData } from "./validation.ts";
import { isKeyboardKeyActive } from "../renderer/src/utils/keyActivation.ts";
import { resolveKeySurface } from "../shared/keyAppearance.ts";
import { resolveKeyboardKeyCharacter } from "../renderer/src/utils/keyText.ts";

test("H01 / D04: empty, game and ANSI 104 layouts remain independent", async () => {
  const empty = parseLayoutData(emptyLayout());
  assert.deepEqual([empty.width, empty.height, empty.keys.length], [800, 400, 0]);
  const game = parseLayoutData(gameLayout());
  assert.equal(game.keys.filter(item => item.type === "key").length, 6);
  const source = JSON.parse(await readFile("src/renderer/src/constants/layouts/json/ansi104.json", "utf8"));
  const copy = structuredClone(source);
  assert.equal(copy.keys.length, 104);
  copy.keys[0].x += 8;
  assert.notEqual(source.keys[0].x, copy.keys[0].x);
});

test("K02 / K04 / C05: the label and position can change without rebinding Space", () => {
  const space = gameLayout().keys.find(item => item.id === "key-space");
  assert.ok(space?.type === "key" && space.text);
  assert.equal(space.y, 164);
  space.y += 8;
  space.text.normalCharacter = "回避";
  assert.equal(space.y, 172);
  assert.equal(isKeyboardKeyActive(space.codeMap, ["space"]), true);
  assert.equal(isKeyboardKeyActive(space.codeMap, ["回避"]), false);
  assert.equal(gameLayout().keys[5].y, 164);
});

test("D01 / S02: layouts keep legacy text, overlaps and independent slices", () => {
  const layout = parseLayoutData(layeredLayout());
  const [old, rotated, plain] = layout.keys;
  assert.ok(old.type === "key" && old.text && rotated.type === "key" && plain.type === "key");
  assert.equal(plain.text, undefined);
  assert.equal(resolveKeyboardKeyCharacter(old.text, { shiftPressed: true, capsLockActive: false }), "a");
  assert.deepEqual(layout.keys.map(item => item.id), ["key-A", "key-B", "key-C", "mouse-1"]);
  assert.equal(rotated.rotation, 30);
  assert.equal(resolveKeySurface(rotated, false).nineSlice?.left, 11);
  assert.equal(resolveKeySurface(rotated, true).nineSlice?.left, 6);
});
