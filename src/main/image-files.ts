import { existsSync } from "node:fs";
import path from "node:path";
import {
  imageFileNamePattern,
  imageIdPattern
} from "../shared/imageAssets.ts";
import type { LayoutItemImage } from "@shared/types";

/** Restricts image file access to supported files inside the image directory. */
export const resolveStoredImagePath = (rootPath: string, name: string): string => {
  if (!imageFileNamePattern.test(name)) {
    throw new Error("画像ファイル名が不正です。PNG または SVG を指定してください。");
  }
  return path.join(path.resolve(rootPath), name);
};

/** Resolves registered files and bundled images while retaining old PNG IDs. */
export const resolveStoredImageFileName = (
  rootPath: string,
  imageId: string,
  images: readonly LayoutItemImage[] = []
): string => {
  if (!imageIdPattern.test(imageId)) {
    throw new Error("画像 ID が不正です。");
  }

  const registeredFile = images.find((image) => image.id === imageId)?.fileName;
  if (registeredFile) {
    resolveStoredImagePath(rootPath, registeredFile);
    return registeredFile;
  }

  return ["png", "svg"]
    .map((extension) => `${imageId}.${extension}`)
    .find((name) => existsSync(resolveStoredImagePath(rootPath, name))) ??
    `${imageId}.png`;
};

/** Accepts current image-ID URLs and previously saved explicit PNG URLs. */
export const resolveMediaImageFileName = (
  requestUrl: string,
  rootPath: string,
  images: readonly LayoutItemImage[] = []
): string | null => {
  try {
    const url = new URL(requestUrl);
    if (url.protocol !== "media:" || url.hostname !== "images") return null;

    const name = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (imageFileNamePattern.test(name)) return name;
    if (!imageIdPattern.test(name)) return null;
    return resolveStoredImageFileName(rootPath, name, images);
  } catch {
    return null;
  }
};
