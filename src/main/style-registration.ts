/** 検証を終えた画像だけを新規ファイルに書き、全件の成功後に一覧を更新する。 */
import { closeSync, openSync, unlinkSync, writeFileSync } from "node:fs";
import { inputFormat } from "../shared/imageInput.ts";
import { resolveStoredImagePath } from "./image-files.ts";
import type { LayoutItemImage } from "../shared/types";
import type { StylePackage } from "./style-archive";

export type AssetWriter = (name: string, data: Uint8Array) => () => void;

/** 排他的に新規作成し、途中失敗時にも自分が作成できたものだけを戻す。 */
export const newAssetWriter = (directory: string): AssetWriter => (name, bytes) => {
  const path = resolveStoredImagePath(directory, name);
  const file = openSync(path, "wx");
  const rollback = () => unlinkSync(path);
  try {
    try {
      writeFileSync(file, bytes);
    } finally {
      closeSync(file);
    }
    return rollback;
  } catch (error) {
    rollback();
    throw error;
  }
};

/** 例外で既存の画像や同名のスタイルを巻き込まないよう、追加分だけを追跡する。 */
export const registerAssets = (
  data: StylePackage, write: AssetWriter, commit: (added: LayoutItemImage[]) => void
): void => {
  const added: LayoutItemImage[] = [];
  const undo: Array<() => void> = [];
  try {
    for (const [id, image] of data.assets) {
      const format = inputFormat(image);
      if (format !== "png" && format !== "svg") throw new Error("対応しない画像です。PNG または SVG を選び直してください。");
      const fileName = id + "." + format;
      undo.push(write(fileName, image));
      const state = data.style.images.keyDefault === id ? "通常" : "押下";
      added.push({ id, fileName, label: data.style.name + " " + state });
    }
    commit(added);
  } catch (cause) {
    const errors = [cause];
    for (const rollback of undo.reverse()) {
      try { rollback(); } catch (error) { errors.push(error); }
    }
    if (errors.length > 1) throw new AggregateError(errors, "一部の画像を戻せませんでした。画像フォルダーの権限を確認してください。");
    throw cause;
  }
};
