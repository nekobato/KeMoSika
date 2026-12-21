/** 入力を持たない飾りを配置し、重なったキーの前後へ移動する。 */
import type { DecorationData, LayoutData, LayoutItemData, LayoutItemImage } from "@shared/types";
import type { ImageDimensions } from "@shared/keyAppearance";
import { DECORATION_IMAGES } from "../../../../shared/imageAssets.ts";
import { moveLayerItems } from "../../utils/layerOrder.ts";
import { selectionBounds } from "./selection.ts";
import { assetName } from "./imageRequest.ts";
import { position } from "./geometry.ts";

export type DecorationDirection = "front" | "back";

/** 同梱の飾り、利用者の素材、既定のキーやマウスを元の順番を崩さずに分けて並べる。 */
export const trayImages = (images: LayoutItemImage[]): LayoutItemImage[] => {
  const presets = DECORATION_IMAGES.flatMap(art => images.filter(item => item.id === art.id));
  const other = images.filter(image => !presets.includes(image));
  return [...presets, ...other.filter(row => row.label), ...other.filter(row => !row.label)];
};

/** 指定座標を中心に元の縦横比で収める。既存の飾りを差し替えるときは呼び出さない。 */
export const createDecoration = (
  layout: Pick<LayoutData, "width" | "height">, image: LayoutItemImage, dimensions: ImageDimensions,
  center: { x: number; y: number }, id: string
): DecorationData => {
  const source = DECORATION_IMAGES.find(row => row.id === image.id) ?? dimensions;
  const scale = Math.min(1, layout.width / source.width, layout.height / source.height);
  const width = Math.max(1, position(source.width * scale));
  const height = Math.max(1, position(source.height * scale));
  return {
    id, type: "decoration", image: image.id, name: assetName(image),
    x: position(Math.min(layout.width - width, Math.max(0, center.x - width / 2))),
    y: position(Math.min(layout.height - height, Math.max(0, center.y - height / 2))),
    width, height, rotation: 0
  };
};

/** 回転後の外接枠が重なるキーを優先し、関係ないレイヤー同士の順序は保つ。 */
export const decorationOrder = (items: LayoutItemData[], item: DecorationData) => {
  const box = selectionBounds([item]);
  const keys = items.filter(row => {
    if (row.type !== "key") return false;
    const b = selectionBounds([row]);
    return box.x < b.x + b.width && box.x + box.width > b.x &&
      box.y < b.y + b.height && box.y + box.height > b.y;
  });
  const targets = keys.length ? keys : items.filter(row => row.id !== item.id);
  const index = items.findIndex(row => row.id === item.id);
  const bottom = targets[0];
  const top = targets[targets.length - 1];
  const front = index >= 0 && top && index < items.indexOf(top) ? top.id : undefined;
  const back = index >= 0 && bottom && index > items.indexOf(bottom) ? bottom.id : undefined;
  const label = !targets.length ? "画像のみ" : keys.length
    ? front && back ? "キーの間" : front ? "キーの背面" : "キーの前面"
    : front && back ? "中間" : front ? "最背面" : "最前面";
  return { front, back, label };
};

/** 前後ボタンと一覧のドラッグは、同じ並べ替え規則を使う。 */
export const moveDecoration = (
  items: LayoutItemData[], item: DecorationData, direction: DecorationDirection
): string[] => {
  const target = decorationOrder(items, item)[direction];
  const next = target ? moveLayerItems(items, [item.id], target, direction === "front" ? "before" : "after") : items;
  return next.map(row => row.id);
};
