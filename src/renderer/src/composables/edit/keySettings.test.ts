/** K01～06 入力の再記録とラベル編集が他の設定を変えないことを確認する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { bindCodes, codeLabel, hexColor, pressCode, recolor, releaseCode, renameText, variants, type Capture } from "./keySettings.ts";
import { getActiveKeyboardCodes, isKeyboardKeyActive } from "../../utils/keyActivation.ts";
import { resolveKeyboardKeyCharacter } from "../../utils/keyText.ts";
import type { KeyboardKeyData, KeyboardKeyTextData } from "@shared/types";

test("K01: do not capture repeat, composition or unidentified keys, and keep a chord until all keys rise", () => {
  const first: Capture = { held: [], codes: [] };
  const e = { code: "ShiftLeft", isComposing: false, repeat: false };
  assert.equal(pressCode(first, { ...e, isComposing: true }), first);
  assert.equal(pressCode(first, { ...e, code: "Unknown" }), first);
  const left = pressCode(first, { ...e, shiftKey: true });
  assert.deepEqual(pressCode(first, { ...e, code: "Space", shiftKey: true }).codes, ["shift", "Space"]);
  assert.equal(pressCode(left, { ...e, repeat: true }), left);
  assert.equal(pressCode(left, e), left);
  const both = pressCode(left, { ...e, code: "Space" });
  assert.deepEqual(both.codes, ["ShiftLeft", "Space"]);
  const remaining = releaseCode(both, "ShiftLeft");
  assert.deepEqual(remaining.held, ["Space"]);
  assert.deepEqual(releaseCode(remaining, "Space"), { held: [], codes: both.codes });
});

test("K01/K02: one existing slot, duplicates, independent additions and an intentional chord", () => {
  const base = { codeMap: ["A", "W"] };
  assert.equal(bindCodes({ codeMap: ["space"] }, 1, ["Space"]), undefined);
  assert.ok(isKeyboardKeyActive(["space"], ["Space"]));
  assert.equal(bindCodes(base, 0, ["W"]), undefined);
  assert.equal(bindCodes(base, 2, ["W"]), undefined);
  assert.equal(bindCodes(base, 1, ["D", "D"]), undefined);
  assert.deepEqual(bindCodes(base, 1, ["W"]), { codeMap: ["A", "W"], activationMode: "any" });
  assert.deepEqual(bindCodes(base, 2, ["D"]), { codeMap: ["A", "W", "D"], activationMode: "any" });
  const binding = bindCodes({ codeMap: [] }, 0, ["ShiftLeft", "Space"]);
  assert.ok(binding);
  assert.equal(binding.activationMode, "all");
  assert.deepEqual(base.codeMap, ["A", "W"]);
  assert.ok(isKeyboardKeyActive(binding.codeMap, ["ShiftLeft", "D", "Space"], "all"));
  assert.equal(isKeyboardKeyActive(binding.codeMap, ["ShiftRight", "Space"], "all"), false);
});

test("K03: common modifier matches either side and keeps its label", () => {
  for (const common of ["control", "shift", "meta", "alt"]) {
    const [left, right, both] = variants(common);
    assert.deepEqual(variants(left), variants(right));
    assert.equal(both, common);
    assert.match(codeLabel(right), /^右 /);
    assert.match(codeLabel(left), /^左 /);
    assert.deepEqual(getActiveKeyboardCodes([right], { capsLock: true, numLock: false, scrollLock: false }), [right, common, "capslock"]);
  }
});

const label: KeyboardKeyTextData = { isVisible: false, character: "ジャンプ", size: 30, color: "#173556",
  shift: { isEnabled: true, character: "大ジャンプ", changeOnCapsLock: true } };

test("K04/K05: legacy and modern text update together without losing visibility or modifier settings", () => {
  const updated = renameText({ ...label, normalCharacter: "旧表記" }, "回避");
  assert.deepEqual(updated, { ...label, character: "回避", normalCharacter: "回避" });
  assert.equal(resolveKeyboardKeyCharacter(updated, { shiftPressed: true, capsLockActive: false }), "大ジャンプ");
  assert.equal(resolveKeyboardKeyCharacter(updated, { shiftPressed: true, capsLockActive: true }), "回避");
  assert.equal(renameText(label, "").character, "");
});

test("K06: six digits only, and recoloring does not add labels or move keys", () => {
  for (const invalid of ["", "12345", "1234567", "#12345g", "##123456"]) assert.equal(hexColor(invalid), undefined);
  for (const valid of ["#a0b0c0", " A0B0C0 "]) assert.equal(hexColor(valid), "#A0B0C0");
  const key: KeyboardKeyData = { type: "key", id: "W", x: 5, y: 9, width: 80, height: 80, rotation: 0,
    codeMap: ["W"], images: { keyDefault: "", keyActive: "", keyLocked: "" } };
  const target = { ...key, id: "A", text: { ...label } };
  recolor([key, target], "#2856d5");
  assert.deepEqual(target, { ...key, id: "A", text: { ...label, color: "#2856D5" } });
  assert.equal(key.text, undefined);
});

test("N06: Meta key release finishes missing letter releases without dropping held Shift", () => {
  const combo = { held: ["MetaLeft", "KeyZ"], codes: ["MetaLeft", "Z"] };
  assert.deepEqual(releaseCode(combo, "MetaLeft"), { held: [], codes: combo.codes });
  assert.deepEqual(releaseCode(combo, "MetaLeft", true).held, ["KeyZ"]);
  assert.deepEqual(releaseCode({ ...combo, held: [...combo.held, "ShiftLeft"] }, "MetaLeft").held, ["ShiftLeft"]);
});
