/** 入力記録とラベルの編集規則。確認するまではレイアウトに触らない。 */
import type { KeyboardKeyData, KeyboardKeyTextData, KeyActivationMode } from "@shared/types";
import { keyboardCodeToInputCode, matchCode, modifierAliases } from "../../utils/keyCodes.ts";

export type Binding = { codeMap: string[]; activationMode?: KeyActivationMode };
export type Capture = { held: string[]; codes: string[] };

const labels: Record<string, string> = {
  shift: "Shift", control: "Ctrl", alt: "Alt", meta: "Meta", capslock: "Caps Lock",
  numlock: "Num Lock", scrolllock: "Scroll Lock", space: "Space", escape: "Esc"
};

/** 保存用コードを左右の分かる短い表記にする。 */
export const codeLabel = (code: string): string => {
  const common = modifierAliases.get(code);
  if (common) return (code.endsWith("Left") ? "左 " : "右 ") + labels[common];
  return Object.prototype.hasOwnProperty.call(labels, code) ? labels[code] : code || "未割り当て";
};

/** 左手、右手、左右共通の選択肢。通常キーはそのまま使う。 */
export const variants = (code: string): string[] => {
  const common = modifierAliases.get(code) ?? code;
  const sides = [...modifierAliases].filter(([, alias]) => alias === common).map(([side]) => side);
  return sides.length ? [...sides, common] : [];
};

/** 記録中の入力は割り当て専用にし、編集操作やボタンの既定動作に渡さない。 */
export const consumeRecordingEvent = (event: Pick<KeyboardEvent, "stopImmediatePropagation" | "preventDefault">): void => {
  event.stopImmediatePropagation();
  event.preventDefault();
};

/** 一連の同時押しで同じ物理キーを複数回含めない。 */
export const pressCode = (state: Capture, event: Pick<KeyboardEvent, "repeat" | "code" | "isComposing">
  & Partial<Pick<KeyboardEvent, "shiftKey" | "ctrlKey" | "metaKey" | "altKey">>): Capture => {
  if (event.repeat || event.isComposing || state.held.includes(event.code)) return state;
  const code = keyboardCodeToInputCode(event.code);
  if (!code) return state;
  // 記録開始前から押していた修飾キーは左右の情報がない。共通指定として確認欄に出す。
  const flags = { shift: event.shiftKey, alt: event.altKey, control: event.ctrlKey, meta: event.metaKey };
  const codes = new Set(state.codes);
  for (const [common, active] of Object.entries(flags)) {
    if (active && modifierAliases.get(code) !== common && !variants(common).some(side => codes.has(side))) codes.add(common);
  }
  codes.add(code);
  return { held: [...state.held, event.code], codes: [...codes] };
};

/** macOS のショートカットで文字キーの keyup が省略された場合も、最後の Meta を離すと記録を終える。 */
export const releaseCode = (state: Capture, code: string, metaKey = false): Capture => {
  const metaReleased = !metaKey && modifierAliases.get(code) === "meta";
  const held = state.held.filter(value => value !== code && (!metaReleased || modifierAliases.has(value)));
  return { ...state, held, codes: state.codes };
};

/** 置き換え対象以外と重複する入力は確定させない。 */
export const bindCodes = (base: Binding, index: number, codes: string[]): Binding | undefined => {
  const codeMap = [...base.codeMap];
  if (!codes.length || index < 0 || index > codeMap.length) return;
  codeMap.splice(index, 1);
  const others = new Set(codeMap.map(matchCode));
  if (codes.some(code => !code || others.has(matchCode(code))) || new Set(codes.map(matchCode)).size !== codes.length) return;
  codeMap.splice(index, 0, ...codes);
  return { codeMap, activationMode: codes.length > 1 ? "all" : base.activationMode ?? "any" };
};

/** どちらの世代でも表示文字を読み取れるよう、既存フィールドだけを同期する。 */
export const renameText = (text: KeyboardKeyTextData, label: string): KeyboardKeyTextData => {
  const next = { ...text };
  if (text.normalCharacter !== undefined) next.normalCharacter = label;
  if (text.character !== undefined || text.normalCharacter === undefined) next.character = label;
  return next;
};

/** 入力欄と見本の色を同じ形式で扱い、6桁以外は適用しない。 */
export const hexColor = (input: string): string | undefined => {
  const hex = input.trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(hex) ? "#" + hex.toUpperCase() : undefined;
};

/** 選択したキーに既存の文字がある場合だけ一括で色を変える。 */
export const recolor = (keys: KeyboardKeyData[], color: string): void => {
  const value = hexColor(color);
  if (!value) return;
  for (const key of keys) if (key.text) key.text.color = value;
};
