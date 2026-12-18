/** Load only the dedicated viewer build and render a bounded set of isolated images. */
import { app, BrowserWindow } from "electron";
import { readFile, lstat } from "node:fs/promises";
import { join } from "node:path";
import type { LayoutItemImage } from "../../shared/types";
import { root } from "../static";
import { imagePath } from "../utils/image";
import { assertStoredImageData } from "../image-data.ts";
import { resolveStoredImageFileName, resolveStoredImagePath } from "../image-files.ts";

/** No app entry, arbitrary file route, source map or dev server is ever reachable. */
export const loadDisplayPage = async () => {
  const files = [
    ["/kemo/", "kemo.html", "text/html; charset=utf-8"],
    ["/kemo/assets/view.js", "assets/view.js", "text/javascript; charset=utf-8"],
    ["/kemo/assets/view.css", "assets/view.css", "text/css; charset=utf-8"]
  ];
  const page = new Map<string, { mime: string; bytes: Buffer }>();
  for (const [url, file, mime] of files) {
    page.set(url, { mime, bytes: await readFile(join(root, "kemo", file)) });
  }
  return page;
};

/** 登録した画像と同梱素材だけを参照し、シンボリックリンクは読み込まない。 */
export const storedAsset = async (id: string, images: LayoutItemImage[]) => {
  const name = resolveStoredImageFileName(imagePath, id, images);
  const registered = images.some(image => image.id === id && image.fileName === name);
  const directory = registered ? imagePath : join(app.getAppPath(), "resources", "default-images");
  const path = resolveStoredImagePath(directory, name);
  const info = await lstat(path);
  if (!info.isFile() || info.size > 10 * 1024 * 1024) throw new Error("invalid image");
  const bytes = await readFile(path);
  assertStoredImageData(bytes, name);
  return { name, bytes };
};

/** Decode SVG only as an image. Never execute source markup or send the original bytes. */
export const prepareImages = async (
  sources: Map<string, string>, images: LayoutItemImage[], signal: AbortSignal
): Promise<Map<string, Buffer>> => renderImages(sources, id => storedAsset(id, images), signal);

/** ネットワークとファイル経路を持たない同じ復号環境で、共有前の検証と押下画像の生成も行う。 */
export const renderImages = async (
  sources: Map<string, string>,
  read: (id: string) => Promise<{ name: string; bytes: Buffer }>,
  signal: AbortSignal,
  darken = false
): Promise<Map<string, Buffer>> => {
  const result = new Map<string, Buffer>();
  if (!sources.size) return result;
  if (sources.size > 256) throw new Error("too many images");
  const worker = new BrowserWindow({
    show: false,
    webPreferences: {
      partition: "kemo-image-conversion", sandbox: true, contextIsolation: true,
      nodeIntegration: false, webSecurity: true, devTools: false
    }
  });
  const web = worker.webContents;
  web.setWindowOpenHandler(() => ({ action: "deny" }));
  web.session.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  web.session.webRequest.onBeforeRequest((request, done) => {
    done({ cancel: !request.url.startsWith("data:") });
  });
  /** Close the sandbox even if a decode hangs or setup is cancelled. */
  const destroy = (): void => {
    if (!worker.isDestroyed()) worker.destroy();
  };
  const timeout = setTimeout(destroy, 15_000);
  signal.addEventListener("abort", destroy, { once: true });
  try {
    const html = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:">`;
    await worker.loadURL("data:text/html," + encodeURIComponent(html));
    let totalBytes = 0;
    for (const [id, alias] of sources) {
      signal.throwIfAborted();
      const { name, bytes } = await read(id);
      if (bytes.length > 10 * 1024 * 1024) throw new Error("invalid image");
      assertStoredImageData(bytes, name);
      const mime = name.endsWith(".svg") ? "image/svg+xml" : "image/png";
      if (mime === "image/png" && (bytes.length < 24 || bytes.readUInt32BE(16) > 4096 ||
          bytes.readUInt32BE(20) > 4096)) throw new Error("image dimensions");
      signal.throwIfAborted();
      // 挿入する値は固定の MIME・フィルター文字列と Base64 だけに限定する。
      const encoded: string = await web.executeJavaScript(`(async () => {
        const image = new Image();
        image.src = "data:${mime};base64,${bytes.toString("base64")}";
        await image.decode();
        const w = image.naturalWidth, h = image.naturalHeight;
        if (!w || !h || w > 4096 || h > 4096) throw new Error("image size");
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const context = canvas.getContext("2d");
        context.filter = "${darken ? "brightness(84%)" : "none"}";
        context.drawImage(image, 0, 0);
        return canvas.toDataURL("image/png").split(",")[1];
      })()`);
      const png = Buffer.from(encoded, "base64");
      totalBytes += png.length;
      if (!png.length || totalBytes > 32 * 1024 * 1024) throw new Error("image budget");
      result.set(alias, png);
    }
    return result;
  } finally {
    signal.removeEventListener("abort", destroy);
    clearTimeout(timeout);
    destroy();
  }
};
