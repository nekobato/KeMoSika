import type { KeyActivationMode } from "@shared/types";
import type { KeyboardLockState } from "@shared/app-api";
import { matchCode, modifierAliases } from "./keyCodes.ts";

type LockStateValues = Pick<
  KeyboardLockState,
  "capsLock" | "numLock" | "scrollLock"
>;

const lockCodeEntries = [
  ["capsLock", "capslock"],
  ["numLock", "numlock"],
  ["scrollLock", "scrolllock"]
] as const satisfies readonly (readonly [keyof LockStateValues, string])[];

/** 押下中のキーに、左右共通の修飾キーと有効なロックキーを加える。 */
export const getActiveKeyboardCodes = (
  downKeys: readonly string[],
  lockState: LockStateValues
): string[] => {
  const active = new Set(downKeys);
  for (const code of downKeys) {
    const alias = modifierAliases.get(code);
    if (alias) active.add(alias);
  }
  for (const [stateKey, code] of lockCodeEntries) {
    if (lockState[stateKey]) active.add(code);
  }
  return [...active];
};

/**
 * Returns whether a keyboard item should be active for the current pressed keys.
 * Empty key entries are ignored, and a key item without usable entries stays inactive.
 */
export const isKeyboardKeyActive = (
  codes: readonly string[],
  downKeys: readonly string[],
  mode: KeyActivationMode = "any"
): boolean => {
  const configuredCodes = codes.filter((code) => code.length > 0);
  if (configuredCodes.length === 0) return false;

  const isDown = (code: string): boolean => downKeys.some(input => matchCode(input) === matchCode(code));
  return mode === "all"
    ? configuredCodes.every(isDown)
    : configuredCodes.some(isDown);
};
