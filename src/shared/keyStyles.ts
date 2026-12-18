/** キーの見た目だけを表す。入力、位置、文字列、フォントとサイズは含まない。 */
import { DEFAULT_KEY_IMAGES } from "./imageAssets.ts";
import { maxImageBufferBytes } from "./imageInput.ts";
import type { KeyboardKeyAppearance, KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "./types";

export type KeyStyle = {
  id: string;
  name: string;
  appearance: KeyboardKeyAppearance;
  images: Pick<KeyboardKeyData["images"], KeyboardKeyImageState>;
  color: string;
};

export const styleExtension = ".kemosika-style";
export const maxStyleBytes = maxImageBufferBytes * 2 + 64 * 1024;
export const maxStyleName = 128;

/** 元のスタイルは残し、すでに番号がある場合はその次を提案する。 */
export const nextStyleName = (name: string, existing: readonly KeyStyle[]): string => {
  const names = new Set(existing.map(style => style.name));
  const base = name.replace(/ [1-9][0-9]*$/, "");
  const root = names.has(base) ? base : name;
  let serial = 2;
  while (true) {
    const suffix = " " + serial++;
    const candidate = root.slice(0, maxStyleName - suffix.length).trimEnd() + suffix;
    if (!names.has(candidate)) return candidate;
  }
};

/** 80 px の原画で雲や星が固定されるように、背景ごとの境界を使う。 */
const preset = (id: string, name: string, color: string, edges: NineSliceInsets): KeyStyle => ({
  id, name, color,
  appearance: { type: "image", nineSlice: { keyDefault: { ...edges }, keyActive: { ...edges } } },
  images: { keyDefault: "preset_" + id + "_v1", keyActive: "preset_" + id + "_pressed_v1" }
});

export const keyPresets: readonly KeyStyle[] = [
  { id: "simple", name: "シンプル", color: "#71D4FE", appearance: { type: "standard" }, images: { keyDefault: "", keyActive: "" } },
  preset("sky", "青空", "#173556", { left: 31, right: 33, top: 24, bottom: 41 }),
  preset("night", "星空", "#FFE8BB", { left: 25, right: 23, top: 24, bottom: 30 }),
  preset("retro", "レトロ", "#7E2E18", { left: 16, right: 16, top: 12, bottom: 20 })
];

/** 標準キーや同梱プリセットの画像から作るときは、元の見本の文字色を使う。 */
export const initialStyleColor = (image: string): string => {
  const id = image === DEFAULT_KEY_IMAGES.keyDefault ? "" : image;
  return keyPresets.find(style => style.images.keyDefault === id)?.color ?? "#173556";
};

type SliceSettings = NonNullable<KeyboardKeyAppearance["nineSlice"]>;

/** 自動生成時、押下側が未調整なら編集中の通常側と同じ四辺を表示・保存する。 */
export const styleInsets = (edges: SliceSettings, automatic: boolean): SliceSettings =>
  automatic && !edges.keyActive && edges.keyDefault
    ? { ...edges, keyActive: { ...edges.keyDefault } }
    : edges;

/** 試着で確かめた描画設定だけをコピーし、他のキーやプリセットと四辺を共有しない。 */
export const styledKey = (key: KeyboardKeyData, style: KeyStyle): KeyboardKeyData => {
  const edges = style.appearance.nineSlice;
  const appearance: KeyboardKeyAppearance = { type: style.appearance.type };
  if (edges) {
    appearance.nineSlice = {};
    if (edges.keyDefault) appearance.nineSlice.keyDefault = { ...edges.keyDefault };
    if (edges.keyActive) appearance.nineSlice.keyActive = { ...edges.keyActive };
  }
  return {
    ...key, appearance, images: { ...key.images, ...style.images },
    ...(key.text ? { text: { ...key.text, color: style.color } } : {})
  };
};

/** 選択しているキーの固有名には通常・押下の参照を使う。 */
export const presetName = (key: KeyboardKeyData): string | undefined =>
  keyPresets.find(style => style.appearance.type === "image" && key.images.keyDefault === style.images.keyDefault &&
    key.images.keyActive === style.images.keyActive)?.name;

/** 外観以外は見本の値に固定し、実際のレイアウト情報を含めない。 */
export const styleExample = (style: KeyStyle, label: string, width: number, x: number): KeyboardKeyData => styledKey({
  type: "key", id: label, x, y: 0, width, height: 80, rotation: 0,
  codeMap: [], images: { keyDefault: "", keyActive: "", keyLocked: "" },
  text: { isVisible: true, normalCharacter: label, size: 30, color: style.color }
}, style);
