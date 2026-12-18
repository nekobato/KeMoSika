/** キャンバス操作と数値欄で共通の境界条件を検証する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { fitLabel, position, readNumber, resizeFromHandle, wrapRotation } from "./geometry.ts";

test("rotation continues in both directions across a full turn", () => {
  for (const [degrees, expected] of [[390, 30], [-390, -30], [-270, 90], [1080, 0], [-720, 0], [361.25, 1.25]]) {
    assert.equal(wrapRotation(degrees), expected);
  }
});

test("incomplete input retains the previous value instead of saving zero", () => {
  for (const draft of ["", " ", "-", ".", "-.", "NaN", "Infinity", "12px", "0xff", "1e2"]) {
    assert.equal(readNumber(draft, -4096, 4096), undefined);
  }
});

test("clamping occurs on the complete number, with precision only when requested", () => {
  assert.equal(readNumber("480", 40, 4096), 480);
  assert.equal(readNumber("４８０", 40, 4096), 480);
  assert.equal(readNumber("-12.5", -4096, 4096), -12.5);
  assert.equal(readNumber("75.5", 1, 4096), 75.5);
  assert.equal(readNumber("75.5", 1, 4096, 0), 76);
  assert.equal(readNumber("0", 1, 4096), 1);
  assert.equal(readNumber("4097", 1, 4096), 4096);
});

test("pointer coordinates stay within the persisted layout bounds", () => {
  assert.equal(position(4097), 4096);
  assert.equal(position(-4100), -4096);
  assert.equal(position(30.0000001), 30);
});

test("key labels fit both axes without enlarging the configured font", () => {
  assert.equal(fitLabel(50, 32, 80, 16), 0.5);
  assert.equal(fitLabel(144, 14, 60, 20), 0.5);
  assert.equal(fitLabel(144, 72, 80, 20), 1);
  const tiny = fitLabel(1, 1, 80, 20);
  assert.ok(tiny > 0 && tiny * 80 <= 1);
});

test("C04: the opposite corner stays fixed for all eight handles, including a 47° rotation", () => {
  for (const rotation of [0, 47, -85, 90, 180, 360]) {
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      const item = { x: 312, y: 72, width: 80, height: 80, rotation };
      const resized = resizeFromHandle(item, [dx, dy], dx ? 109 : 80, dy ? 111 : 80);
      /** 反対側の固定点を中心から独立に復元する。 */
      const fixed = (box: Omit<typeof item, "rotation">) => {
        const r = rotation * Math.PI / 180;
        return [
          box.x + box.width / 2 - dx * box.width / 2 * Math.cos(r) + dy * box.height / 2 * Math.sin(r),
          box.y + box.height / 2 - dx * box.width / 2 * Math.sin(r) - dy * box.height / 2 * Math.cos(r)
        ];
      };
      const origin = fixed(item);
      assert.ok(fixed(resized).every((value, i) => Math.abs(origin[i] - value) < 0.001));
    }
  }
});
