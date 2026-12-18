/** 追加専用のキーを作る。試着中の画像や既存の割り当てを変更しない。 */
import { keyPresets, presetName, styledKey } from "../../../../shared/keyStyles.ts";
import { matchCode } from "../../utils/keyCodes.ts";
import { selectionBounds } from "./selection.ts";
import type { KeyboardKeyData, LayoutItemData } from "@shared/types";
import { coordinateLimit, position } from "./geometry.ts";
import type { Binding } from "./keySettings.ts";

export type Part = "key" | "mouse" | "wasd" | "arrows" | "space";
export type KeySet = Exclude<Part, "key" | "mouse">;
type Point = { x: number; y: number };

export const partNames: Record<Part, string> = {
  key: "キー", wasd: "WASD", arrows: "方向キー", space: "スペース", mouse: "マウス"
};

export const keysInSet = {
  wasd: [["W", "W"], ["A", "A"], ["S", "S"], ["D", "D"]],
  arrows: [["up", "↑"], ["left", "←"], ["down", "↓"], ["right", "→"]],
  space: [["Space", "Space"]]
} as const;

/** 長い表示名は文字の自動縮小に任せる。単一キーは正方形を保つ。 */
export const labelWidth = (label: string): number =>
  Math.min(224, Math.max(80, 48 + Array.from(label).length * 36));

/** 見本と確定後で文字、押下条件、外観が一致するキーを作る。 */
export const namedKey = (
  base: KeyboardKeyData, center: Point, binding: Binding, label: string, width = labelWidth(label)
): KeyboardKeyData => ({
  ...base,
  x: position(center.x - width / 2), y: position(center.y - 40), width, height: 80,
  codeMap: [...binding.codeMap], activationMode: binding.activationMode ?? "any",
  appearance: { type: "standard" },
  text: {
    ...base.text, isVisible: true, normalCharacter: label, size: 30, color: "#71d4fe",
    shift: { isEnabled: false, changeOnCapsLock: true, character: label }
  }
});

/** 全体の中心を合わせる。座標の上限でも隣のキーとの12pxの間隔を崩さない。 */
export const createKeySet = (set: KeySet, center: Point, fresh: () => KeyboardKeyData): KeyboardKeyData[] => {
  const space = set === "space";
  const width = space ? 224 : 80;
  const x = Math.min(position(center.x - (space ? 112 : 132)), coordinateLimit - (space ? 0 : 184));
  const y = Math.min(position(center.y - (space ? 40 : 86)), coordinateLimit - (space ? 0 : 92));
  return keysInSet[set].map(([code, label], index) => namedKey(fresh(), {
    x: x + width / 2 + (space ? 0 : index === 0 ? 92 : (index - 1) * 92),
    y: y + 40 + (index === 0 ? 0 : 92)
  }, { codeMap: [code] }, label, width));
};

/** 対応する単独キーが一意なら、通常の名前で識別できる組み込みスタイルを見本と新規キーに使う。 */
export const matchingCap = (key: KeyboardKeyData, items: readonly LayoutItemData[]) => {
  const codes = key.codeMap.map(matchCode);
  const matches = items.filter((item): item is KeyboardKeyData => item.type === "key" &&
    item.codeMap.length === 1 && codes.includes(matchCode(item.codeMap[0])));
  matches.sort((a, b) => b.width - a.width);
  if (!matches.length || matches[0].width === matches[1]?.width) return { key };
  const source = matches[0];
  const preset = keyPresets.find(entry => entry.name === presetName(source));
  return { key: preset ? styledKey(key, preset) : key, source };
};

type Box = { x: number; y: number; width: number; height: number };

/** 同入力の上段か、セットの場合は既存パーツの右隣に空きがあれば利用する。手動ドロップは変更しない。 */
export const placeBeside = (keys: KeyboardKeyData[], items: LayoutItemData[], visible: Box): KeyboardKeyData[] => {
  if (!items.length || !keys.length) return keys;
  const current = selectionBounds(keys);
  const group = selectionBounds(items);
  const target = keys.length === 1 && matchingCap(keys[0], items).source;
  const row = target ? selectionBounds([target]) : group;
  const left = row.x + (row.width - current.width) / 2;
  const top = row.y + (row.height - current.height) / 2;
  const horizontal = [{ x: row.x + row.width + 12, y: top }, { x: row.x - current.width - 12, y: top }];
  const vertical = [{ x: left, y: row.y - current.height - 12 }, { x: left, y: row.y + row.height + 12 }];
  const candidates = target ? [...vertical, ...horizontal] : [...horizontal, ...vertical];
  const obstacles = items.map(item => selectionBounds([item]));
  const dest = candidates.find(({ x, y }) => x >= visible.x && y >= visible.y &&
    x + current.width <= visible.x + visible.width && y + current.height <= visible.y + visible.height &&
    obstacles.every(box => box.x >= x + current.width || box.y >= y + current.height ||
      box.x + box.width <= x || box.y + box.height <= y));
  if (!dest) return keys;
  return keys.map(key => ({ ...key, x: position(key.x + dest.x - current.x), y: position(key.y + dest.y - current.y) }));
};
