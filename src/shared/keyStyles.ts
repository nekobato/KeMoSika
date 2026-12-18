/** キーの見た目だけを表す。入力、位置、文字列、フォントとサイズは含まない。 */
import type { KeyboardKeyAppearance, KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "./types";

export type KeyStyle = {
  id: string;
  name: string;
  appearance: KeyboardKeyAppearance;
  images: Pick<KeyboardKeyData["images"], KeyboardKeyImageState>;
  color: string;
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
