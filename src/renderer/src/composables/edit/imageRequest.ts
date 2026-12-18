/** 読み込み中に選択が移ったとき、古い対象への書き込みを防ぐ。 */
import type { LayoutData, LayoutItemData, LayoutItemImage, MouseButtonName } from "@shared/types";
import type { KeyImageType, MouseRingImageType } from "@/types/app";
import { replaceKeyImage } from "../../../../shared/keyAppearance.ts";
import { DECORATION_IMAGES } from "../../../../shared/imageAssets.ts";
import { imageLabel } from "../../../../shared/imageInput.ts";
import { mouseButtonDefinitions } from "../../utils/mouseButtons.ts";

export type MouseSlot = "mouseDefault" | MouseRingImageType | `${MouseButtonName}Active`;
export type ItemSlot = KeyImageType | MouseSlot | "decoration";
export type ImageSlot = ItemSlot | "background";
export type ImageRequest = { layoutId: string; itemId?: string; slot: ImageSlot; original: string; reset: boolean };

export const imageTitles: Record<ImageSlot, string> = {
  decoration: "飾りの画像", background: "背景画像", keyDefault: "通常", keyActive: "押したとき", mouseDefault: "本体画像",
  ring: "リング画像", pointer: "ポインター画像", leftActive: "左ボタン", rightActive: "右ボタン",
  middleActive: "中央ボタン", x1Active: "X1", x2Active: "X2"
};
const bundledNames: Record<string, string> = {
  default_key_normal: "標準キー（通常）", default_key_pressed: "標準キー（押下）",
  key_default: "キー（通常）", key_active: "キー（押下）", default_mouse_generated_v1: "マウス",
  default_mouse_left_active: "左ボタン（旧）", default_mouse_middle_active: "中央ボタン（旧）",
  default_mouse_right_active: "右ボタン（旧）", default_mouse_right_click: "右クリック（旧）",
  default_mouse_left_click: "左クリック（旧）", default_mouse_middle_click: "中央クリック（旧）",
  default_mouse_default: "マウス（旧）", default_mouse_scroll_up: "上スクロール", default_mouse_scroll_down: "下スクロール"
};

/** 登録名、既定素材の和名、従来ファイル名の順で表示する。 */
export const assetName = (item: LayoutItemImage): string => {
  if (item.label) return item.label;
  const decoration = DECORATION_IMAGES.find(image => item.id === image.id);
  if (decoration) return decoration.label;
  if (Object.prototype.hasOwnProperty.call(bundledNames, item.id)) return bundledNames[item.id];
  const button = mouseButtonDefinitions.find(({ name }) => item.id.startsWith("default_mouse_generated_" + name + "_"));
  return button ? imageTitles[`${button.name}Active`] : imageLabel(item.fileName);
};

/** 同名素材は表示上だけ連番を付け、参照先と保存名を維持する。 */
export const assetLabels = (images: readonly LayoutItemImage[]): Map<string, string> => {
  const used = new Set<string>();
  const result = new Map<string, string>();
  for (const image of images) {
    const base = assetName(image);
    let name = base;
    let number = 1;
    while (used.has(name)) name = base + " (" + (++number) + ")";
    used.add(name);
    result.set(image.id, name);
  }
  return result;
};

/** 現在の画像、用途、対象 ID とリセット対象の有無を固定する。 */
export const captureImageRequest = (layout: LayoutData, item: LayoutItemData | undefined, slot: ImageSlot): ImageRequest | undefined => {
  const layoutId = layout.id;
  if (slot === "background") return { layoutId, slot, original: layout.background.image, reset: false };
  if (!item || !layout.keys.some(entry => entry.id === item.id && entry.type === item.type)) return;
  const target = { layoutId, itemId: item.id, slot };
  if (slot === "keyActive" || slot === "keyDefault") {
    if (item.type !== "key") return;
    return { ...target, original: item.images[slot], reset: Boolean(item.appearance?.nineSlice?.[slot]) };
  }
  if (slot === "decoration" && item.type === "decoration") return { ...target, original: item.image, reset: false };
  if (item.type !== "mouse") return;
  const button = mouseButtonDefinitions.find(({ name }) => name + "Active" === slot);
  const original = slot === "mouseDefault" ? item.images.mouseDefault
    : slot === "ring" || slot === "pointer" ? item.ring.images[slot]
    : button && item.buttonOverlays[button.name].active;
  if (original === undefined) return;
  return { ...target, original, reset: false };
};

/** 画面切り替え、削除、別の画像の適用後に遅れて届いた結果を捨てる。 */
export const matchesImageRequest = (request: ImageRequest, layout?: LayoutData, item?: LayoutItemData): boolean => {
  if (!layout || layout.id !== request.layoutId) return false;
  const current = captureImageRequest(layout, item, request.slot);
  return !!current && request.itemId === current.itemId && request.original === current.original && request.reset === current.reset;
};

/** 置換後の見本と確定処理に同じ画像合成を使う。 */
export const withImage = (item: LayoutItemData, slot: ImageSlot, id: string, name?: string): LayoutItemData => {
  if (item.type === "decoration") return slot === "decoration" && id && id !== item.image
    ? { ...item, image: id, name: name || item.name } : item;
  if (item.type === "key") return slot === "keyDefault" || slot === "keyActive" ? replaceKeyImage(item, slot, id) : item;
  if (slot === "mouseDefault") return { ...item, images: { ...item.images, mouseDefault: id } };
  if (slot === "ring" || slot === "pointer") {
    return { ...item, ring: { ...item.ring, images: { ...item.ring.images, [slot]: id } } };
  }
  const button = mouseButtonDefinitions.find(({ name }) => name + "Active" === slot);
  if (!button) return item;
  const overlays = item.buttonOverlays;
  return { ...item, buttonOverlays: { ...overlays, [button.name]: { ...overlays[button.name], active: id } } };
};
