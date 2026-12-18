/** 回転後の外枠を基準に、選んだ行または列の間隔をそろえる。 */
import type { LayoutItemData } from "@shared/types";
import { coordinateLimit, position } from "./geometry.ts";
import { selectionBounds } from "./selection.ts";

export type Direction = "x" | "y";
export type Anchor = "start" | "center" | "end";
export type Placement = { id: string; value: number };

/** 主軸方向での先端と寸法、直交方向での重なり判定に使う区間を取得する。 */
const project = (item: LayoutItemData, axis: Direction) => {
  const box = selectionBounds([item]);
  const size = axis === "x" ? box.width : box.height;
  const start = box[axis];
  const cross = axis === "x" ? box.y : box.x;
  const depth = axis === "x" ? box.height : box.width;
  return { item, start, size, mid: start + size / 2, cross, end: cross + depth, center: cross + depth / 2 };
};

type Projection = ReturnType<typeof project>;
type Line = { targets: Projection[]; gap: number; reason?: undefined } | { reason: string };
const ambiguous = "行や列を特定できません。同じ段の項目だけを選択してください。";

/** 一方の中心線がもう一方に入るものを同じ段とする。候補が複数、または連鎖して段をまたぐ場合は拒否する。 */
export const alignmentLine = (items: readonly LayoutItemData[], axis: Direction): Line => {
  const boxes = items.map(item => project(item, axis));
  const row = new Set<Projection>();
  for (const box of boxes) {
    for (const other of boxes) {
      if (box !== other && box.center > other.cross && box.center < other.end) {
        row.add(box);
        row.add(other);
      }
    }
  }
  if (row.size < 2) return { reason: axis === "x" ? "同じ行の項目を2個以上選んでください。" : "同じ列の項目を2個以上選んでください。" };
  const targets = [...row].sort((a, b) => a.mid - b.mid);
  if (targets.some((box, index) => index && box.mid === targets[index - 1].mid) ||
    Math.max(...targets.map(box => box.cross)) >= Math.min(...targets.map(box => box.end))) return { reason: ambiguous };
  const gap = Math.max(0, position(targets[1].start - targets[0].start - targets[0].size));
  return { targets, gap };
};

/** 基準を固定し、全員が座標範囲に収まる場合だけ適用候補を返す。元の項目は変更しない。 */
export const arrange = (line: Line, axis: Direction, anchor: Anchor, gap: number): Placement[] | undefined => {
  if (!("targets" in line) || !Number.isFinite(gap) || gap < 0 || gap > coordinateLimit) return;
  const { targets } = line;
  const start = targets[0].start;
  const last = targets[targets.length - 1];
  const span = targets.reduce((amount, box) => amount + box.size, 0) + gap * (targets.length - 1);
  const delta = last.start + last.size - start - span;
  let next = start + delta * ({ start: 0, center: 0.5, end: 1 })[anchor];
  const result: Placement[] = [];
  for (const box of targets) {
    const value = Math.round((box.item[axis] + next - box.start) * 1000) / 1000;
    if (!Number.isFinite(value) || Math.abs(value) > coordinateLimit) return;
    result.push({ id: box.item.id, value });
    next += box.size + gap;
  }
  return result;
};
