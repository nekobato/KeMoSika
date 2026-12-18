/** 保存済みのアーカイブでは PNG と SVG だけを受け付ける。 */
import { isSvgImageData, pngSignature } from "../shared/imageInput.ts";
export { isSvgImageData };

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
