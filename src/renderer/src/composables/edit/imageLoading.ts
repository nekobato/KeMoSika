/** ファイル選択とドロップのどちらでも、保存前に実画像を読み込んで確認する。 */
import { imageLabel, inputFormat, maxImageBufferBytes } from "@shared/imageInput";
import type { ImageDimensions } from "@shared/keyAppearance";
import type { ImageSaveBufferInput } from "@shared/app-api";

/** SVG を実行可能な文書として挿入せず、画像として復号する。 */
export const imageSize = async (src: string): Promise<ImageDimensions> => {
  const image = new Image();
  image.src = src;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("画像の大きさを確認できません。");
  return { width: image.naturalWidth, height: image.naturalHeight };
};

/** エディタの既存の画像ポリシーで許可されている data URL を生成する。 */
const dataUrl = (data: ArrayBuffer, type: string) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(new Blob([data], { type }));
});

/** 対応形式と容量を確認する。ファイルパスは main に送らない。 */
export const readImage = async (file: File): Promise<ImageSaveBufferInput> => {
  if (file.size > maxImageBufferBytes) throw new Error("画像は1件10 MiBまでです。小さい画像を選んでください。");
  const buffer = await file.arrayBuffer();
  const format = inputFormat(new Uint8Array(buffer));
  if (!format) throw new Error("PNG、JPEG、SVG のいずれかを選び直してください。");
  try {
    await imageSize(await dataUrl(buffer, format === "svg" ? "image/svg+xml" : "image/" + format));
  } catch {
    throw new Error("画像を開けません。破損していない画像を選び直してください。");
  }
  return { buffer, label: imageLabel(file.name) };
};
