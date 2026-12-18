/** MacBook Air の修飾キーが対応する物理キーだけで点灯することを検証する。 */
import assert from "node:assert/strict";
import test from "node:test";
import { UiohookKey } from "uiohook-napi";
import {
  getActiveKeyboardCodes,
  isKeyboardKeyActive
} from "../../utils/keyActivation.ts";
import { keyCodeMap } from "../../utils/keyCodes.ts";
import layout from "./json/macbookAir2022.json" with { type: "json" };

test("MacBook Air keeps Command, Control, Option and Shift separate", () => {
  const expected = [
    [UiohookKey.Meta, ["mba22-command-left"]],
    [UiohookKey.MetaRight, ["mba22-command-right"]],
    [UiohookKey.Ctrl, ["mba22-ctrl-left"]],
    [UiohookKey.CtrlRight, []],
    [UiohookKey.Alt, ["mba22-option-left"]],
    [UiohookKey.AltRight, ["mba22-option-right"]],
    [UiohookKey.Shift, ["mba22-shift-left"]],
    [UiohookKey.ShiftRight, ["mba22-shift-right"]]
  ] as const;

  for (const [keycode, ids] of expected) {
    const code = keyCodeMap[keycode];
    assert.ok(code);
    const active = getActiveKeyboardCodes([code], {
      capsLock: false,
      numLock: false,
      scrollLock: false
    });
    const keys = layout.keys.filter((item) =>
      isKeyboardKeyActive(item.codeMap, active)
    );
    assert.deepEqual(keys.map((item) => item.id), ids);
  }
});
