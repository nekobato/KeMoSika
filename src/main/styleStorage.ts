/** 旧版のレイアウト読み込みが config.json を置換しても、個人のスタイルを失わないようにする。 */
import { imageFileNamePattern } from "../shared/imageAssets.ts";
import type { LayoutItemImage } from "../shared/types";
import type { KeyStyle } from "../shared/keyStyles";
import { storageAdvice } from "../shared/storageAdvice.ts";
import { parseKeyStyle } from "./style-archive.ts";

export type StyleFile = { version: 1; keyStyles: KeyStyle[]; images: LayoutItemImage[] };

/** 既存の画像を重複させずに合流する。同じ ID で異なる画像に差し替わる場合は保存を止める。 */
export const joinImages = (common: LayoutItemImage[], protectedImages: LayoutItemImage[]): LayoutItemImage[] => {
  if (!protectedImages.length) return common;
  const images = new Map(common.map(image => [image.id, image]));
  for (const entry of protectedImages) {
    const existing = images.get(entry.id);
    if (existing && existing.fileName !== entry.fileName) {
      throw new Error(storageAdvice.styleFile);
    }
    if (!existing) images.set(entry.id, entry);
  }
  return [...images.values()];
};

/** 画像の実体は共用し、使用する画像の登録情報とスタイルを同時に書く。 */
export const styleFile = (keyStyles: KeyStyle[], images: LayoutItemImage[]): StyleFile => {
  const checked = keyStyles.map(parseKeyStyle);
  const used = new Set(checked.flatMap(style => Object.values(style.images).filter(Boolean)));
  const registered = images.filter(image => used.has(image.id));
  const ids = new Set(registered.map(image => image.id));
  if (new Set(checked.map(style => style.id)).size !== checked.length ||
      new Set(checked.map(style => style.name)).size !== checked.length ||
      registered.length !== ids.size || ids.size !== used.size ||
      registered.some(image => !imageFileNamePattern.test(image.fileName))) {
    throw new Error(storageAdvice.styleFile);
  }
  return { version: 1, keyStyles: checked, images: registered };
};
