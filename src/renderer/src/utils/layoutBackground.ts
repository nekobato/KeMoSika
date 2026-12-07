import type { LayoutData } from "@shared/types";
import { getStoredImageSource } from "../../../shared/imageAssets.ts";

export const DEFAULT_LAYOUT_BACKGROUND_COLOR = "#252525";

export type LayoutBackgroundStyle = {
  "--layout-background-color": string;
  "--layout-background-image": string;
};

/**
 * Converts persisted layout background settings into safe CSS custom properties.
 */
export const createLayoutBackgroundStyle = (
  background?: LayoutData["background"],
): LayoutBackgroundStyle => ({
  "--layout-background-color":
    background?.color || DEFAULT_LAYOUT_BACKGROUND_COLOR,
  "--layout-background-image":
    background?.image && getStoredImageSource(background.image)
      ? `url("${getStoredImageSource(background.image)}")`
      : "none",
});
