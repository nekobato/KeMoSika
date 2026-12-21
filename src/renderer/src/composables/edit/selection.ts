/** レイヤーとキャンバスの選択、表示名、移動の規則。 */
import { codeLabel } from "./keySettings.ts";
import type { LayoutItemData } from "@shared/types";
import type { LayerSelectionRequest } from "../../utils/layerOrder";

/** 項目の位置や寸法と角度だけを受け渡す。 */
export type Geometry = Pick<LayoutItemData, "x" | "y" | "width" | "height" | "rotation">;
export type SelectionState = { ids: string[]; anchor?: string };

/** 追加・範囲選択では最初の行を基点として保持し、出力順の ID 集合を返す。 */
export const selectItem = (
  items: readonly LayoutItemData[], selection: SelectionState, request: LayerSelectionRequest
): SelectionState => {
  const { itemId, range, additive } = request;
  const order = items.map(item => item.id);
  const target = order.indexOf(itemId);
  if (target < 0) return selection;
  const anchor = selection.anchor ? order.indexOf(selection.anchor) : -1;
  if (range && anchor >= 0) {
    const ids = order.slice(Math.min(target, anchor), Math.max(target, anchor) + 1);
    return { ids, anchor: selection.anchor };
  }
  if (!additive) return { ids: [itemId], anchor: itemId };
  const next = new Set(selection.ids);
  if (next.has(itemId)) next.delete(itemId);
  else next.add(itemId);
  const ids = order.filter(id => next.has(id));
  return { ids, anchor: selection.anchor && next.has(selection.anchor) ? selection.anchor : ids[0] };
};

/** 文字なしや同名の行でも入力先を確認できる表記を使う。 */
export const itemName = (item: LayoutItemData): string => {
  if (item.type === "decoration") return item.name;
  if (item.type === "mouse") return "マウス";
  return (item.text?.character ?? item.text?.normalCharacter)?.trim() || codeLabel(item.codeMap[0] ?? "");
};

/** 入力コードを表示名とは独立した手がかりにする。 */
export const assignment = (item: LayoutItemData): string => {
  if (item.type === "decoration") return "画像";
  if (item.type === "mouse") return "";
  return item.codeMap.map(codeLabel).join(item.activationMode === "all" ? " + " : " / ") || "未割り当て";
};

/** WASD の各入力が一意な場合だけ4個のショートカットを表示する。 */
export const movementKeys = (items: readonly LayoutItemData[]): string[] => {
  const ids: string[] = [];
  for (const code of ["W", "A", "S", "D"]) {
    const matches = items.filter(item => item.type === "key" && item.codeMap.length === 1 && item.codeMap[0] === code);
    if (matches.length !== 1) return [];
    ids.push(matches[0].id);
  }
  return ids;
};

/** 変形の開始値と数値ダイアログに必要な項目だけをコピーする。 */
export const geometryOf = ({ x, y, width, height, rotation }: Geometry): Geometry =>
  ({ x, y, width, height, rotation });

/** 回転した項目を含む選択範囲を算出する。 */
export const selectionBounds = (items: readonly Geometry[]) => {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const { x, y, width, height, rotation } of items) {
    const rad = rotation * Math.PI / 180;
    const cosine = Math.abs(Math.cos(rad)), sine = Math.abs(Math.sin(rad));
    const halfWidth = (width * cosine + height * sine) / 2;
    const halfHeight = (height * cosine + width * sine) / 2;
    left = Math.min(left, x + width / 2 - halfWidth);
    top = Math.min(top, y + height / 2 - halfHeight);
    right = Math.max(right, x + width / 2 + halfWidth);
    bottom = Math.max(bottom, y + height / 2 + halfHeight);
  }
  if (!items.length) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: round(left), y: round(top), width: round(right - left), height: round(bottom - top) };
};

/** 配置データに使う単位は0.001pxとする。 */
const round = (value: number): number => Math.round(value * 1000) / 1000;

/** グループの端が座標制限に届いたら、全員を同じ移動量で止める。 */
export const shiftItems = (items: readonly Geometry[], axis: "x" | "y", delta: number): boolean => {
  if (!items.length || !Number.isFinite(delta)) return false;
  const values = items.map(item => item[axis]);
  const limited = round(Math.max(-4096 - Math.min(...values), Math.min(4096 - Math.max(...values), delta)));
  if (!limited) return false;
  for (const item of items) item[axis] = round(item[axis] + limited);
  return true;
};

/** 外接枠の両端と中央のうち最も近い位置にそろえ、実際に使ったガイドだけを返す。 */
export const snapOrigin = (
  box: Omit<Geometry, "rotation">, guides: { x: number[]; y: number[] }, threshold: number
) => {
  const lines: { x?: number; y?: number } = {};
  /** 画面上の距離をレイアウトの単位に換算済みのしきい値と比較する。 */
  const offset = (axis: "x" | "y", size: number) => {
    let best = Infinity;
    for (const point of [box[axis], box[axis] + size, box[axis] + size / 2]) {
      for (const line of guides[axis]) {
        const delta = line - point;
        if (Math.abs(delta) > threshold || Math.abs(delta) >= Math.abs(best)) continue;
        best = delta;
        lines[axis] = line;
      }
    }
    return Number.isFinite(best) ? best : 0;
  };
  return { dx: offset("x", box.width), dy: offset("y", box.height), lines };
};

/** 同じ表示名と割り当てを持つ複数行には座標を添える。完全に重なる行は番号でも区別する。 */
export const layerHints = (items: readonly LayoutItemData[]): Map<string, string> => {
  const groups = new Map<string, LayoutItemData[]>();
  const result = new Map<string, string>();
  for (const item of items) {
    const key = JSON.stringify([itemName(item), assignment(item)]);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const label = assignment(group[0]);
    const points = group.map(item => Math.round(item.x) + ", " + Math.round(item.y));
    const unique = new Set(points).size === points.length;
    group.forEach((item, index) => {
      const location = unique ? points[index] : " #" + (index + 1);
      result.set(item.id, group.length === 1 ? label : [label, location].filter(Boolean).join(" · "));
    });
  }
  return result;
};
