import { net, protocol } from "electron";
import { pathToFileURL } from "node:url";
import { imagePath, resolveImageFilePath } from "./utils/image";
import { resolveMediaImageFileName } from "./image-files.ts";
import type { LayoutItemImage } from "@shared/types";

/**
 * Registers media:// as a secure app-local image scheme before app ready.
 */
export const registerMediaSchemePrivileges = (): void => {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "media",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true
      }
    }
  ]);
};

/**
 * Resolves image-ID URLs and legacy file URLs inside the image store.
 */
export const resolveMediaImagePath = (
  requestUrl: string,
  images: readonly LayoutItemImage[] = []
): string | null => {
  const fileName = resolveMediaImageFileName(requestUrl, imagePath, images);
  return fileName ? resolveImageFilePath(fileName) : null;
};

/**
 * Handles media:// image requests without exposing arbitrary local files.
 */
export const registerMediaProtocol = (
  getImages: () => readonly LayoutItemImage[]
): void => {
  protocol.handle("media", async (request) => {
    const targetPath = resolveMediaImagePath(request.url, getImages());

    if (!targetPath) {
      return new Response("Not found", { status: 404 });
    }

    const response = await net.fetch(pathToFileURL(targetPath).toString());
    if (!targetPath.endsWith(".svg")) return response;

    const headers = new Headers(response.headers);
    headers.set("Content-Type", "image/svg+xml");
    headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox");
    return new Response(response.body, { status: response.status, headers });
  });
};
