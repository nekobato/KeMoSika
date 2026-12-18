/** 旧版が全設定を書き戻しても、形式4の原本に触れられないように別ファイルに分ける。 */
import type { LayoutData, LayoutItemImage } from "../shared/types";
import { storageAdvice } from "../shared/storageAdvice.ts";
import type { ConfigData } from "../shared/app-api";
import { parseLayoutData } from "./validation.ts";

type Entry = { index: number; layout: LayoutData };
export type CompatibleConfig = ConfigData & { decorationRevision?: string };
export type DecorationFile = {
  version: 4;
  entries: Entry[];
  pending?: { revision: string; entries: Entry[] };
};
type Writer = {
  compatible: (config: CompatibleConfig) => void;
  decorations: (file: DecorationFile) => void;
  revision: () => string;
};

/** 飾りのないレイアウトは旧版と同じ場所で読み書きする。 */
export const hasDecoration = (layout: LayoutData): boolean =>
  layout.keys.some(item => item.type === "decoration");

/** 参照切れのまま新たに登録しない。すでにあるデータは削除せず、画像の選び直しを許す。 */
export const assertDecorationImages = (
  layout: LayoutData, images: LayoutItemImage[], exists: (fileName: string) => boolean
): void => {
  const seen = new Set<string>();
  for (const item of layout.keys) {
    if (item.type !== "decoration" || seen.has(item.image)) continue;
    const image = images.find(row => row.id === item.image);
    if (!image || !exists(image.fileName)) {
      throw new Error(storageAdvice.decorationImage);
    }
    seen.add(item.image);
  }
};

/** 2ファイルの変更では、共通設定の確定印がある場合だけ次の版を読む。 */
const activeEntries = (config: CompatibleConfig, file: DecorationFile): Entry[] => {
  if (file.version !== 4) throw new Error("この飾りの保存形式には対応していません。対応版で開いてください。");
  const entries = file.pending && file.pending.revision === config.decorationRevision
    ? file.pending.entries : file.entries;
  if (!Array.isArray(entries) || (config.decorationRevision && entries.length === 0)) {
    throw new Error("飾りのレイアウトが見つかりません。保存ファイルの組み合わせを確認してください。");
  }
  return entries;
};

/** 旧版で追加・削除された通常レイアウトも残す。衝突や未対応の要素を黙って捨てない。 */
export const joinLayouts = (config: CompatibleConfig, file: DecorationFile): LayoutData[] => {
  const layouts = [...config.layouts];
  const ids = new Set(layouts.map(layout => layout.id));
  for (const { index, layout } of activeEntries(config, file)) {
    const checked = parseLayoutData(layout);
    if (!Number.isSafeInteger(index) || index < 0 || !hasDecoration(checked) || ids.has(checked.id)) {
      throw new Error("飾りのレイアウト情報が一致しません。設定の原本を残し、バックアップを確認してください。");
    }
    ids.add(checked.id);
    layouts.splice(index, 0, checked);
  }
  return layouts;
};

/** 片側だけなら1回の書き込み。形式をまたぐときは先に準備し、共通設定の置き換えで確定する。 */
export const persistLayouts = (
  previous: CompatibleConfig, file: DecorationFile, next: ConfigData, write: Writer
): void => {
  const entries: Entry[] = [];
  const layouts = next.layouts.filter((layout, index) => {
    if (!hasDecoration(layout)) return true;
    entries.push({ index, layout });
    return false;
  });
  const current = activeEntries(previous, file);
  const compatible: CompatibleConfig = { layouts, images: next.images, decorationRevision: previous.decorationRevision };
  if (compatible.decorationRevision === undefined) delete compatible.decorationRevision;
  if (JSON.stringify(current) === JSON.stringify(entries)) {
    // 旧版が確定印を消していた場合も、次の保存からファイル消失を検出する。
    if (entries.length && !compatible.decorationRevision) compatible.decorationRevision = write.revision();
    write.compatible(compatible);
    return;
  }
  const settled: DecorationFile = { version: 4, entries };
  if (previous.decorationRevision && entries.length &&
      JSON.stringify(previous.layouts) === JSON.stringify(layouts) &&
      JSON.stringify(previous.images) === JSON.stringify(next.images)) {
    write.decorations(settled);
    return;
  }
  // 最後の1件を消したことを未確定（印なし）と区別し、以後は通常設定だけでも開けるようにする。
  const revision = entries.length ? write.revision() : "";
  write.decorations({ version: 4, entries: current, pending: { revision, entries } });
  write.compatible({ ...compatible, decorationRevision: revision });
  try {
    write.decorations(settled);
  } catch {
    // 確定後の整理だけが失敗した場合は、次の起動でも確定印から同じ結果を読み出せる。
    console.warn("飾りの保存は完了しました。次の更新時に旧データを整理します。");
  }
};
