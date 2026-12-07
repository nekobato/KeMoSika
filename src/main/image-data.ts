const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const maxSvgBytes = 10 * 1024 * 1024;

/** Recognizes a UTF-8 SVG document without embedding it in application markup. */
export const isSvgImageData = (data: Uint8Array): boolean => {
  if (data.byteLength > maxSvgBytes) return false;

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

/** Checks that archive image bytes match their declared PNG or SVG file type. */
export const assertStoredImageData = (
  data: Uint8Array,
  fileName: string
): void => {
  const isValid = fileName.endsWith(".svg")
    ? isSvgImageData(data)
    : fileName.endsWith(".png") &&
      pngSignature.every((byte, index) => data[index] === byte);

  if (!isValid) {
    throw new Error(`${fileName} は有効な PNG または SVG 画像ではありません。`);
  }
};
