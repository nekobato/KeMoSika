import assert from "node:assert/strict";
import test from "node:test";
import {
  getActiveKeyboardCodes,
  isKeyboardKeyActive
} from "./keyActivation.ts";

const locksOff = { capsLock: false, numLock: false, scrollLock: false };

test("each side activates its own and legacy modifier assignments", () => {
  const idle = getActiveKeyboardCodes([], locksOff);
  for (const name of ["Shift", "Meta", "Control", "Alt"]) {
    const legacy = name.toLowerCase();
    const left = name + "Left";
    const right = name + "Right";
    for (const [held, other] of [[left, right], [right, left]]) {
      const active = getActiveKeyboardCodes([held, "A"], locksOff);
      assert.equal(isKeyboardKeyActive([held], active), true);
      assert.equal(isKeyboardKeyActive([other], active), false);
      assert.equal(isKeyboardKeyActive([legacy], active), true);
      assert.equal(isKeyboardKeyActive([legacy, "A"], active, "all"), true);
      assert.equal(isKeyboardKeyActive([left, right], active, "all"), false);
    }
    const both = getActiveKeyboardCodes([left, right], locksOff);
    assert.equal(isKeyboardKeyActive([left, right], both, "all"), true);
    assert.equal(both.filter((code) => code === legacy).length, 1);
    assert.equal(isKeyboardKeyActive([legacy], idle), false);
  }
});

test("combines physically held keys with enabled Lock keys", () => {
  assert.deepEqual(
    getActiveKeyboardCodes(["a", "capslock"], {
      capsLock: true,
      numLock: true,
      scrollLock: false
    }),
    ["a", "capslock", "numlock"]
  );
});

test("any mode activates when at least one configured key is down", () => {
  assert.equal(isKeyboardKeyActive(["Control", "A"], ["A"], "any"), true);
  assert.equal(isKeyboardKeyActive(["Control", "A"], ["B"], "any"), false);
});

test("all mode activates only when every configured key is down", () => {
  assert.equal(isKeyboardKeyActive(["Control", "A"], ["A"], "all"), false);
  assert.equal(
    isKeyboardKeyActive(["Control", "A"], ["Control", "A"], "all"),
    true
  );
});

test("an empty key map never activates", () => {
  assert.equal(isKeyboardKeyActive([], ["A"], "any"), false);
  assert.equal(isKeyboardKeyActive([], ["A"], "all"), false);
});

test("missing mode preserves the existing any-key behavior", () => {
  assert.equal(isKeyboardKeyActive(["Control", "A"], ["A"]), true);
});
