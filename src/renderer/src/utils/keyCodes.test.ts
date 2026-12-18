import assert from "node:assert/strict";
import test from "node:test";
import { UiohookKey } from "uiohook-napi";
import { keyboardCodeToInputCode, keyCodeMap } from "./keyCodes.ts";

test("normalizes DOM keyboard codes to visualizer input codes", () => {
  assert.deepEqual(
    [
      "KeyA",
      "Digit1",
      "ArrowUp",
      "NumpadAdd",
      "NumpadEnter",
      "F19",
    ].map(keyboardCodeToInputCode),
    ["A", "1", "up", "numpad+", "numpadenter", "f19"],
  );
});

test("records the same physical modifier side as the native input hook", () => {
  const modifiers = [
    ["ShiftLeft", UiohookKey.Shift],
    ["ShiftRight", UiohookKey.ShiftRight],
    ["MetaLeft", UiohookKey.Meta],
    ["MetaRight", UiohookKey.MetaRight],
    ["ControlLeft", UiohookKey.Ctrl],
    ["ControlRight", UiohookKey.CtrlRight],
    ["AltLeft", UiohookKey.Alt],
    ["AltRight", UiohookKey.AltRight],
  ] as const;

  for (const [code, keycode] of modifiers) {
    assert.equal(keyboardCodeToInputCode(code), code);
    assert.equal(keyCodeMap[keycode], code);
  }
});

test("returns an empty code for unsupported DOM keys", () => {
  assert.equal(keyboardCodeToInputCode("AudioVolumeUp"), "");
});

test("maps Caps, Num, and Scroll Lock consistently", () => {
  assert.deepEqual(
    ["CapsLock", "NumLock", "ScrollLock"].map(keyboardCodeToInputCode),
    ["capslock", "numlock", "scrolllock"],
  );
  assert.deepEqual(
    [keyCodeMap[58], keyCodeMap[69], keyCodeMap[70]],
    ["capslock", "numlock", "scrolllock"],
  );
});

test("maps extended uiohook codes without colliding with function keys", () => {
  assert.equal(keyCodeMap[3613], "ControlRight");
  assert.equal(keyCodeMap[3675], "MetaLeft");
  assert.equal(keyCodeMap[57416], "up");
  assert.equal(keyCodeMap[102], "f19");
});
