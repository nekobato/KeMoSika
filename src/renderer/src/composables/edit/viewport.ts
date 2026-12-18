/** キャンバスと配信用の座標を変換する。倍率と編集用背景は保存データに含めない。 */
import type { LayoutData } from "@shared/types";
import { createLayoutBackgroundStyle } from "../../utils/layoutBackground.ts";

type Size = { width: number; height: number };
type Point = { x: number; y: number };
export type WorkSurface = "white" | "black" | "output";

export const zoomSteps = [0.1, 0.25, 0.5, 0.625, 0.75, 0.8, 1, 1.25, 1.5, 2, 3, 4];

/** 上端の寸法表示と下端の操作欄を避け、1倍まででなるべく大きく表示する。 */
export const fitCanvas = (viewport: Size, layout: Size): number =>
  Math.max(0.01, Math.floor(Math.min(
    1, (viewport.width - 60) / layout.width, (viewport.height - 128) / layout.height
  ) * 1000) / 1000);

/** 表示の中心を同じレイアウト座標に保ったまま、倍率または表示枠を変える。 */
export const viewScroll = (center: Point, view: Size, zoom: number, padding: number): Point => ({
  x: padding + center.x * zoom - view.width / 2,
  y: padding + center.y * zoom - view.height / 2
});

/** パンや拡大後の画面位置からレイアウトの点を逆算する。 */
export const layoutPoint = (point: Point, origin: Point, zoom: number): Point => ({
  x: (point.x - origin.x) / zoom,
  y: (point.y - origin.y) / zoom
});

/** 表示用の色は常に別オブジェクトにし、画像の重ね合わせは出力処理と共有する。 */
export const workBackground = (background: LayoutData["background"], surface: WorkSurface) =>
  createLayoutBackgroundStyle(surface === "output" ? background : {
    color: surface === "white" ? "#ffffff" : "#000000", image: ""
  });

/** 既存の範囲外の寸法は、該当欄を変更した場合にだけ新しい規則に従う。 */
export const validDimension = (value: string, original: number): boolean =>
  value === String(original) || (/^\d+$/.test(value) && Number(value) >= 40 && Number(value) <= 4096);
