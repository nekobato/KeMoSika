/** 画像ライブラリに取り込める実データの形式と上限を両プロセスで共有する。 */
export const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const maxImageBufferBytes = 10 * 1024 * 1024;

/** Recognizes a UTF-8 SVG document without embedding it in application markup. */
export const isSvgImageData = (data: Uint8Array): boolean => {
  if (data.byteLength > maxImageBufferBytes) return false;

  try {
    const source = new TextDecoder("utf-8", { fatal: true })
      .decode(data)
      .trim()
      .replace(/^(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*/, "");

    return /^<svg\b[^>]*\/>\s*$/.test(source) ||
      /^<svg\b[^>]*>[\s\S]*<\/svg>\s*$/.test(source);
  } catch {
    return false;
  }
};


/** ファイル名を信頼せずに形式を絞り、実際の復号は画像デコーダーで行う。 */
export const inputFormat = (bytes: Uint8Array): "png" | "jpeg" | "svg" | undefined => {
  if (!bytes.length || bytes.length > maxImageBufferBytes) return;
  if (pngSignature.every((byte, i) => bytes[i] === byte)) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (isSvgImageData(bytes)) return "svg";
};

/** フォルダー名や制御文字を一覧の表示名に含めない。ファイルの保存には ID を使う。 */
export const imageLabel = (name: string): string =>
  (name.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\.(?:png|jpe?g|svg)$/i, "").trim().slice(0, 256);
