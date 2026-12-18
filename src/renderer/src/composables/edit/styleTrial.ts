/** 試着と一括適用の境界。適用範囲は明示的に指定するときだけ変更する。 */
import type { LayoutData, LayoutItemData } from "@shared/types";
import { styledKey, type KeyStyle } from "../../../../shared/keyStyles.ts";

export type StyleScope = "single" | "selection" | "all";
export type StyleTargets = {
  layoutId: string;
  scope: StyleScope;
  single: string[];
  selection: string[];
  all: string[];
  hidden: number;
  before: Map<string, string>;
};

/** 試着時点の内容を保持し、選択変更や対象の消失を確定前に検出する。 */
export const startTrial = (layout: LayoutData, selected: string[], detailId: string | undefined, hidden: string[]): StyleTargets => {
  const keys = layout.keys.filter(item => item.type === "key");
  const all = keys.map(item => item.id);
  const selection = all.filter(id => selected.includes(id));
  const single = detailId && selection.includes(detailId) ? [detailId] : [];
  const scope = !selected.length ? "all" : detailId && selected.length > 1 ? "single" : "selection";
  return {
    layoutId: layout.id, scope, single, selection, all,
    hidden: all.filter(id => hidden.includes(id)).length,
    before: new Map(keys.map(key => [key.id, JSON.stringify(key)]))
  };
};

/** 1つでも違う対象になった場合は部分適用せず、そのまま取り消せるようにする。 */
export const canStyle = (targets: StyleTargets, layout: LayoutData): boolean => {
  if (layout.id !== targets.layoutId || !targets[targets.scope].length) return false;
  const items = new Map(layout.keys.map(item => [item.id, item]));
  return targets[targets.scope].every(id => {
    const current = items.get(id);
    return current?.type === "key" && targets.before.get(id) === JSON.stringify(current);
  });
};

/** プレビューと保存で同じ描画を使い、対象外の要素は同一のままにする。 */
export const tryStyle = (layout: LayoutData, targets: StyleTargets, style: KeyStyle): LayoutItemData[] | undefined => {
  if (!canStyle(targets, layout)) return;
  const ids = new Set(targets[targets.scope]);
  return layout.keys.map(item => item.type === "key" && ids.has(item.id) ? styledKey(item, style) : item);
};
