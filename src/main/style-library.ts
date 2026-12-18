/** マイスタイルの参照、押下生成と登録。画像の復号は隔離した描画環境に限定する。 */
import { dialog, type BrowserWindow } from "electron";
import { writeFile } from "node:fs/promises";
import { nanoid } from "nanoid/non-secure";
import { styleExtension, type KeyStyle } from "../shared/keyStyles.ts";
import { inputFormat, maxImageBufferBytes } from "../shared/imageInput.ts";
import type { LayoutExportResult, StyleRegistration } from "../shared/app-api";
import { renderImages, storedAsset } from "./browserDisplay/assets";
import { getStore, getStyles, registerStyle, createImage } from "./store";
import { parseId, parseLayoutImportArchiveInput } from "./validation.ts";
import { imagePath } from "./utils/image";
import {
  checkStyleBounds, decodeStyle, encodeStyle, parseKeyStyle, remapStyle, styleAssets, styleName, type StylePackage
} from "./style-archive.ts";
import { newAssetWriter, registerAssets } from "./style-registration.ts";

/** 画像ファイルそのものを表示せず、復号済み PNG を表示する。 */
const dataUrl = (png: Buffer) => "data:image/png;base64," + png.toString("base64");

/** SVG は自然寸法で描画し、アルファと縦横を保った PNG を一枚だけ返す。 */
const pressedImage = async (id: string): Promise<Buffer> => {
  const images = getStore().images;
  const raster = await renderImages(new Map([[id, id]]), key => storedAsset(key, images), new AbortController().signal, true);
  const png = raster.get(id);
  if (!png?.length || png.length > maxImageBufferBytes) throw new Error("画像を小さくしてからもう一度お試しください。");
  return png;
};

/** 試着・調整中は設定や画像ファイルを増やさない。 */
export const previewPressed = async (id: unknown) => dataUrl(await pressedImage(parseId(id)));

/** 個別キー用の確定済み押下画像を追加する。登録前に失敗したら新規画像だけを戻す。 */
export const createPressed = async (source: unknown) => {
  const bytes = await pressedImage(parseId(source));
  const id = nanoid();
  const fileName = id + ".png";
  const label = "自動生成（押下）";
  const discard = newAssetWriter(imagePath)(fileName, bytes);
  try {
    createImage(id, fileName, label);
    return { id, fileName, label };
  } catch (error) {
    discard();
    throw error;
  }
};

/** 参照が実在し、復号できるかを上書きや登録より前に調べる。 */
const inspect = async ({ style, assets }: StylePackage) => {
  const sources = new Map(styleAssets(style).map(id => [id, id]));
  const rendered = await renderImages(sources, async id => {
    const bytes = assets.get(id);
    if (!bytes) throw new Error("必要な画像がありません。画像を選び直してください。");
    const ext = inputFormat(bytes);
    if (ext !== "png" && ext !== "svg") throw new Error("画像の形式を確認してください。");
    return { name: id + "." + ext, bytes: Buffer.from(bytes) };
  }, new AbortController().signal);
  checkStyleBounds(style, rendered);
  return rendered;
};

/** 元の画像が見つからなければ、未完成のスタイルを作らない。 */
const localPackage = async (style: KeyStyle): Promise<StylePackage> => {
  const images = getStore().images;
  const assets = new Map<string, Uint8Array>();
  for (const id of styleAssets(style)) assets.set(id, (await storedAsset(id, images)).bytes);
  return { style, assets };
};

/** 非同期の画像読み込み中に別の保存が完了する場合も登録直前に再確認する。 */
const commit = (data: StylePackage, preview?: Record<string, string>): StyleRegistration => {
  const { style, assets } = data;
  const current = getStyles();
  if (current.some(item => item.name === style.name)) return { kind: "conflict", style, preview };
  const registered = new Set(getStore().images.map(image => image.id));
  if (current.some(item => item.id === style.id) || [...assets.keys()].some(id => registered.has(id))) {
    throw new Error("画像の登録が重なりました。もう一度お試しください。");
  }
  registerAssets(data, newAssetWriter(imagePath), added => registerStyle(style, added));
  return { kind: "saved", style, images: getStore().images };
};

/** 既存画像は再利用し、自動生成の押下画像だけを確定時に追加する。 */
export const saveStyle = async (input: unknown): Promise<StyleRegistration> => {
  if (!input || typeof input !== "object" || !("style" in input) || !("automatic" in input) || typeof input.automatic !== "boolean") {
    throw new Error("スタイルの指定を確認してください。");
  }
  const style = { ...parseKeyStyle(input.style), id: nanoid() };
  if (getStyles().some(item => item.name === style.name)) return { kind: "conflict", style };
  if (input.automatic) style.images.keyActive = style.images.keyDefault;
  const full = await localPackage(style);
  const added = new Map<string, Uint8Array>();
  if (input.automatic) {
    const bytes = await pressedImage(style.images.keyDefault);
    const id = nanoid();
    style.images.keyActive = id;
    full.assets.set(id, bytes);
    added.set(id, bytes);
  }
  await inspect(full);
  return commit({ style, assets: added });
};

/** 名前の競合時は復号した見本だけを返し、別名で確定されるまで何も登録しない。 */
export const importStyle = async (input: unknown): Promise<StyleRegistration> => {
  const { fileName, buffer } = parseLayoutImportArchiveInput(input);
  const decoded = decodeStyle(new Uint8Array(buffer), fileName);
  if (input && typeof input === "object" && "name" in input && input.name !== undefined) decoded.style.name = styleName(input.name);
  const pending = remapStyle(decoded, nanoid(), nanoid);
  const rendered = await inspect(pending);
  const preview = Object.fromEntries([...rendered].map(([id, bytes]) => [id, dataUrl(bytes)]));
  return commit(pending, preview);
};

/** main のネイティブダイアログで指定された場所だけに、検証済みのアーカイブを出力する。 */
export const exportStyle = async (win: BrowserWindow, payload: unknown): Promise<LayoutExportResult> => {
  const id = parseId(payload);
  const style = getStyles().find(item => item.id === id);
  if (!style) throw new Error("スタイルが見つかりません。選び直してください。");
  const data = await localPackage(parseKeyStyle(style));
  await inspect(data);
  const archive = encodeStyle(data);
  const result = await dialog.showSaveDialog(win, {
    title: "スタイルを書き出す",
    defaultPath: style.name.replace(/[\\/:*?"<>|]/g, "_") + styleExtension,
    filters: [{ name: "KeMoSika スタイル", extensions: [styleExtension.slice(1)] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const filePath = result.filePath.toLowerCase().endsWith(styleExtension) ? result.filePath : result.filePath + styleExtension;
  await writeFile(filePath, archive, filePath === result.filePath ? undefined : { flag: "wx" });
  return { canceled: false, filePath, imageCount: data.assets.size };
};
