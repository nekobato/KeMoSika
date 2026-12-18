/** マイスタイルの入出力。配布データにはローカルIDやキー入力、レイアウトを含めない。 */
import { createHash } from "node:crypto";
import { strToU8, unzipSync, zipSync } from "fflate";
import type { KeyboardKeyAppearance, NineSliceInsets } from "../shared/types";
import { maxStyleBytes, maxStyleName, styleExtension, type KeyStyle } from "../shared/keyStyles.ts";
import { imageIdPattern } from "../shared/imageAssets.ts";
import { maxImageBufferBytes, inputFormat } from "../shared/imageInput.ts";
import { assertKeyAppearance } from "./validation.ts";
import { assertStoredImageData } from "./image-data.ts";
import { importImageMap } from "./layout-import.ts";

export type StylePackage = { style: KeyStyle; assets: Map<string, Uint8Array> };
const manifest = "style.json";
const metaLimit = 16384;
const damaged = "スタイルファイルが壊れています。書き出し直してから選んでください。";
const wrongType = "スタイル情報がありません。レイアウト全体はホームから読み込んでください。";

/** 任意の追加フィールドや埋め込みデータを保存形式へ持ち込まない。 */
function record(value: unknown, fields: readonly string[]): asserts value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !fields.includes(key))) {
    throw new Error(damaged);
  }
}

/** ID はファイル名・URL・相対パスとして扱わない。 */
const reference = (id: unknown): string => {
  if (typeof id !== "string" || !imageIdPattern.test(id)) throw new Error("画像の参照が不正です。選び直してください。");
  return id;
};

/** 共有時に利用者が指定したスタイル名だけを残す。 */
export const styleName = (value: unknown): string => {
  if (typeof value !== "string" || !value.trim() || value.length > maxStyleName || /[\x00-\x1f\x7f]/.test(value)) {
    throw new Error("スタイル名を1〜" + maxStyleName + "文字で入力してください。");
  }
  return value.trim();
};

/** IPC とファイルの両方に同じ検証を適用し、列挙したプロパティだけを返す。 */
export const parseKeyStyle = (input: unknown): KeyStyle => {
  record(input, ["id", "name", "color", "appearance", "images"]);
  record(input.images, ["keyDefault", "keyActive"]);
  record(input.appearance, ["type", "nineSlice"]);
  assertKeyAppearance(input.appearance, "style.appearance");
  if (input.appearance.type !== "image" || typeof input.color !== "string" || !/^#[a-fA-F0-9]{6}$/.test(input.color)) {
    throw new Error("画像か文字色が不正です。設定し直してください。");
  }
  const images = {
    keyDefault: reference(input.images.keyDefault),
    keyActive: input.images.keyActive === "" ? "" : reference(input.images.keyActive)
  };
  const appearance: KeyboardKeyAppearance = { type: "image" };
  if (input.appearance.nineSlice !== undefined) {
    const slices = input.appearance.nineSlice;
    record(slices, ["keyDefault", "keyActive"]);
    appearance.nineSlice = {};
    for (const side of ["keyDefault", "keyActive"] as const) {
      if (slices[side] === undefined) continue;
      if (!images[side]) throw new Error(damaged);
      record(slices[side], ["top", "right", "bottom", "left"]);
      appearance.nineSlice[side] = { ...(slices[side] as NineSliceInsets) };
    }
  }
  return { id: reference(input.id), name: styleName(input.name), images, appearance, color: input.color };
};

/** 同じ画像を2箇所で参照する場合もファイルは1個にする。 */
export const styleAssets = (style: KeyStyle): string[] =>
  [...new Set(Object.values(style.images).filter(Boolean))];

/** 画像の実寸を超える境界は、既存の値を改変することなく拒否する。 */
export const checkStyleBounds = (style: KeyStyle, rendered: Map<string, Buffer>) => {
  for (const state of ["keyDefault", "keyActive"] as const) {
    const id = style.images[state];
    if (!id) continue;
    const image = rendered.get(id);
    if (!image || image.length < 24) throw new Error("画像が不足しています。元の画像を選び直してください。");
    const edges = style.appearance.nineSlice?.[state];
    if (edges && (edges.left + edges.right >= image.readUInt32BE(16) || edges.top + edges.bottom >= image.readUInt32BE(20))) {
      throw new Error("中央が1 px以上残るように、四辺を調整してください。");
    }
  }
};

/** ローカルの画像参照とファイル内の短い名前を相互に置換する。 */
export const remapStyle = ({ style, assets }: StylePackage, id: string, createId: () => string): StylePackage => {
  const aliases = importImageMap(styleAssets(style), createId);
  const mapped = new Map<string, Uint8Array>();
  for (const [source, target] of aliases) {
    const data = assets.get(source);
    if (!data || !data.length || data.length > maxImageBufferBytes || mapped.has(target)) throw new Error(damaged);
    mapped.set(target, data);
  }
  return {
    style: { ...style, id, images: {
      keyDefault: aliases.get(style.images.keyDefault)!,
      keyActive: aliases.get(style.images.keyActive) ?? ""
    } },
    assets: mapped
  };
};

/** バイト列の欠落や破損を検出する。 */
const digest = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** 画像の実形式を検査し、展開後も上限が明確な無圧縮のZIPにする。 */
export const encodeStyle = (data: StylePackage): Uint8Array => {
  let index = 0;
  const payload = remapStyle({ ...data, style: parseKeyStyle(data.style) }, "style", () => "image" + ++index);
  const files: Record<string, Uint8Array> = {};
  const hashes: Record<string, string> = {};
  for (const [id, bytes] of payload.assets) {
    const format = inputFormat(bytes);
    if (format !== "png" && format !== "svg") throw new Error(damaged);
    const name = id + "." + format;
    files[name] = bytes;
    hashes[name] = digest(bytes);
  }
  files[manifest] = strToU8(JSON.stringify({ app: "KeMoSika", version: 1, style: payload.style, hashes }));
  return zipSync(files, { level: 0 });
};

/** 展開前にファイル数、パス、実寸、圧縮方法を制限し、展開中はディスクに触れない。 */
export const decodeStyle = (bytes: Uint8Array, fileName: string): StylePackage => {
  if (!fileName.toLowerCase().endsWith(styleExtension)) throw new Error(wrongType);
  if (!bytes.length || bytes.length > maxStyleBytes) throw new Error(damaged);
  const seen = new Set<string>();
  const files = unzipSync(bytes, {
    filter(file) {
      if (file.name === "layout.json" || file.name === "manifest.json") throw new Error(wrongType);
      if (seen.has(file.name) || seen.size >= 3 || !file.originalSize || file.size !== file.originalSize ||
        file.compression !== 0 || (file.name === manifest ? file.originalSize > metaLimit :
          !/^image[12]\.(?:png|svg)$/.test(file.name) || file.originalSize > maxImageBufferBytes)) throw new Error(damaged);
      seen.add(file.name);
      return true;
    }
  });
  if (!files[manifest]) throw new Error(wrongType);
  const entry: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(files[manifest]));
  record(entry, ["app", "version", "style", "hashes"]);
  if (entry.app !== "KeMoSika" || entry.version !== 1) throw new Error(wrongType);
  const style = parseKeyStyle(entry.style);
  const ids = styleAssets(style);
  const paths = Object.keys(files).filter(key => key !== manifest);
  record(entry.hashes, paths);
  if (paths.length !== ids.length) throw new Error("画像が不足しているか余分な画像が含まれています。書き出し直してください。");
  const assets = new Map<string, Uint8Array>();
  for (const name of paths) {
    const id = name.split(".")[0];
    const buffer = files[name];
    if (!ids.includes(id) || assets.has(id) || digest(buffer) !== entry.hashes[name]) throw new Error(damaged);
    assertStoredImageData(buffer, name);
    assets.set(id, buffer);
  }
  return { style, assets };
};
