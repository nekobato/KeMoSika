/** 形式4のレイアウトを旧版の設定ファイルから分離し、表示時に再構成する。 */
import Store, { Schema } from "electron-store";
import { nanoid } from "nanoid/non-secure";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveImageFilePath } from "./utils/image";
import { assertDecorationImages, joinLayouts, persistLayouts, type DecorationFile } from "./layoutStorage.ts";
import { DEFAULT_IMAGE_RECORDS } from "../shared/imageAssets.ts";
import { MAX_NINE_SLICE_INSET } from "../shared/keyAppearance.ts";
import type { KeyStyle } from "../shared/keyStyles";
import { storageAdvice, storageMessage } from "../shared/storageAdvice.ts";
import { joinImages, styleFile, type StyleFile } from "./styleStorage.ts";
import type { ConfigData } from "../shared/app-api";
import type { LayoutData, LayoutItemImage } from "@shared/types";

const mouseSpeedSensitivityRange = { min: 1, max: 100 } as const;

const nineSliceSchema = {
  type: "object" as const,
  properties: Object.fromEntries(["top", "right", "bottom", "left"].map((edge) => [
    edge, { type: "integer", minimum: 0, maximum: MAX_NINE_SLICE_INSET }
  ])),
  required: ["top", "right", "bottom", "left"]
};

type ConfigSchema = ConfigData & { keyStyles: KeyStyle[]; decorationRevision?: string };

const schema: Schema<ConfigSchema> = {
  decorationRevision: { type: "string" },
  keyStyles: {
    type: "array",
    items: {
      type: "object",
      properties: {
        id: { type: "string" }, name: { type: "string" }, color: { type: "string" },
        appearance: { type: "object" }, images: { type: "object" }
      },
      required: ["id", "name", "appearance", "images", "color"]
    }
  },
  layouts: {
    type: "array",
    default: [],
    items: {
      type: "object",
      properties: {
        id: {
          type: "string"
        },
        name: {
          type: "string"
        },
        width: {
          type: "number"
        },
        height: {
          type: "number"
        },
        background: {
          type: "object",
          properties: {
            color: {
              type: "string"
            },
            image: {
              type: "string"
            }
          }
        },
        keys: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string"
              },
              id: {
                type: "string"
              },
              x: {
                type: "number"
              },
              y: {
                type: "number"
              },
              width: {
                type: "number"
              },
              height: {
                type: "number"
              },
              rotation: {
                type: "number"
              },
              images: {
                type: "object",
                properties: {
                  keyDefault: {
                    type: "string"
                  },
                  keyActive: {
                    type: "string"
                  },
                  mouseDefault: {
                    type: "string"
                  },
                  mouseLeftClick: {
                    type: "string"
                  },
                  mouseRightClick: {
                    type: "string"
                  },
                  mouseMiddleClick: {
                    type: "string"
                  },
                  mouseScrollUp: {
                    type: "string"
                  },
                  mouseScrollDown: {
                    type: "string"
                  }
                }
              },
              shadow: {
                type: "boolean"
              },
              appearance: {
                type: "object",
                properties: {
                  type: { type: "string", enum: ["standard", "image"] },
                  nineSlice: {
                    type: "object",
                    properties: {
                      keyDefault: nineSliceSchema,
                      keyActive: nineSliceSchema
                    },
                    additionalProperties: false
                  }
                },
                required: ["type"]
              },
              buttonOverlays: {
                type: "object",
                properties: {
                  left: {
                    type: "object",
                    properties: {
                      default: { type: "string" },
                      active: { type: "string" }
                    }
                  },
                  right: {
                    type: "object",
                    properties: {
                      default: { type: "string" },
                      active: { type: "string" }
                    }
                  },
                  middle: {
                    type: "object",
                    properties: {
                      default: { type: "string" },
                      active: { type: "string" }
                    }
                  },
                  x1: {
                    type: "object",
                    properties: {
                      default: { type: "string" },
                      active: { type: "string" }
                    }
                  },
                  x2: {
                    type: "object",
                    properties: {
                      default: { type: "string" },
                      active: { type: "string" }
                    }
                  }
                }
              },
              ring: {
                type: "object",
                properties: {
                  size: {
                    type: "number"
                  },
                  color: {
                    type: "string"
                  },
                  speedSensitivity: {
                    type: "number",
                    minimum: mouseSpeedSensitivityRange.min,
                    maximum: mouseSpeedSensitivityRange.max
                  },
                  images: {
                    type: "object",
                    properties: {
                      ring: {
                        type: "string"
                      },
                      pointer: {
                        type: "string"
                      }
                    }
                  }
                }
              },
              text: {
                type: "object",
                properties: {
                  character: {
                    type: "string"
                  },
                  x: {
                    type: "number"
                  },
                  y: {
                    type: "number"
                  },
                  size: {
                    type: "number"
                  },
                  color: {
                    type: "string"
                  },
                  font: {
                    type: "string"
                  }
                }
              }
            },
            required: ["type", "id", "x", "y", "width", "height"]
          }
        }
      }
    }
  },
  images: {
    type: "array",
    items: {
      type: "object",
      properties: {
        id: {
          type: "string"
        },
        fileName: {
          type: "string"
        },
        label: { type: "string", maxLength: 256 }
      },
      required: ["id", "fileName"]
    }
  }
};

const configDirectory = process.env.KEMOSIKA_CONFIG_DIR;

const store = new Store<ConfigSchema>({
  name: "config",
  schema: schema,
  defaults: {
    keyStyles: [],
    layouts: [],
    images: []
  },
  ...(configDirectory ? { cwd: configDirectory } : {})
});

const decorationName = "layouts-v4";
const folder = dirname(store.path);
let decorationStore: Store<DecorationFile> | undefined;

/** 飾りを使うまでは既存の設定だけを読み、追加のファイルを作らない。 */
const decorations = (): Store<DecorationFile> => decorationStore ??= new Store<DecorationFile>({
  name: decorationName, cwd: folder,
  // 新規作成時だけ空のオブジェクトを許す。既存ファイルの必須項目は activeEntries で検査する。
  schema: {
    version: { type: "integer", const: 4 },
    entries: { type: "array" },
    pending: { type: "object", required: ["revision", "entries"],
      properties: { revision: { type: "string" }, entries: { type: "array" } } }
  }
});

/** 誤って消えたファイルを空の状態で上書きしない。 */
const readDecorations = (revision?: string): DecorationFile => {
  if (existsSync(join(folder, decorationName + ".json"))) {
    try {
      return decorations().store;
    } catch (cause) {
      throw new Error(storageAdvice.decorationFile, { cause });
    }
  }
  if (revision) throw new Error(storageAdvice.missingFile);
  return { version: 4, entries: [] };
};

/** 対象のレイアウトに関係する画像だけを検査する。 */
const assertImages = (layout: LayoutData, images: LayoutItemImage[]) =>
  assertDecorationImages(layout, images, file => existsSync(resolveImageFilePath(file)));

/** 書き込みの確定順序をすべての保存経路で統一する。 */
const save = (next: ConfigData): void => {
  const previous = store.store;
  persistLayouts(previous, readDecorations(previous.decorationRevision), next, {
    compatible: data => { store.store = { ...data, keyStyles: previous.keyStyles }; },
    decorations: data => { decorations().store = data; },
    revision: nanoid
  });
};

const registeredImages = store.get("images");
const missingDefaultImages = DEFAULT_IMAGE_RECORDS.filter(
  (image) => !registeredImages.some((registered) => registered.id === image.id)
);
if (missingDefaultImages.length) {
  store.set("images", [...registeredImages, ...missingDefaultImages]);
}

const styleName = "key-styles";
const stylePath = join(folder, styleName + ".json");
const previousStyles = store.get("keyStyles");
let expectsStyles = existsSync(stylePath);
let styleStore: Store<StyleFile> | undefined;

/** 旧版から独立した一覧を初回登録時に作る。 */
const styles = (): Store<StyleFile> => styleStore ??= new Store<StyleFile>({
  name: styleName, cwd: folder,
  schema: {
    version: { type: "integer", const: 1 },
    images: schema.images,
    keyStyles: schema.keyStyles
  }
});

/** 先行版に登録済みの一覧も、初回読込時に参照画像と一緒に保護する。 */
const readStyles = (): StyleFile => {
  try {
    if (!expectsStyles && !existsSync(stylePath)) {
      const migrated = styleFile(previousStyles, previousStyles.length ? store.get("images") : []);
      if (previousStyles.length) {
        styles().store = migrated;
        expectsStyles = true;
      }
      return migrated;
    }
    const data = styles().store;
    if (data.version !== 1 || !Array.isArray(data.keyStyles) || !Array.isArray(data.images)) {
      throw new Error("マイスタイルのファイルに必要な項目がありません。");
    }
    const checked = styleFile(data.keyStyles, data.images);
    if (checked.images.length !== data.images.length) throw new Error(storageAdvice.styleFile);
    expectsStyles = true;
    return checked;
  } catch (cause) {
    throw new Error(storageAdvice.styleFile, { cause });
  }
};

/** 既存のレイアウト API には個人のスタイル一覧を含めない。 */
export const getStore = (): ConfigData => {
  const data = store.store;
  const images = joinImages(data.images, readStyles().images);
  try {
    return { images, layouts: joinLayouts(data, readDecorations(data.decorationRevision)) };
  } catch (cause) {
    throw new Error(storageMessage(cause) ?? storageAdvice.decorationFile, { cause });
  }
};

/** 古い設定の保存・レイアウト読込からスタイルを上書きさせない。 */
export const setStore = ({ layouts, images }: ConfigData): ConfigData => {
  images = joinImages(images, readStyles().images);
  for (const layout of layouts) assertImages(layout, images);
  save({ layouts, images });
  return { layouts, images };
};

/** 追加分だけを検証し、既存の別レイアウトで画像が欠けてもその原本と読み込み先を保つ。 */
export const appendImportedLayout = (layout: LayoutData, added: LayoutItemImage[]): void => {
  const current = getStore();
  const images = [...current.images, ...added];
  assertImages(layout, images);
  save({ layouts: [...current.layouts, layout], images });
};

/** 登録済みスタイルの元画像は削除対象から外す。 */
export const styleUses = (id: string, styles = getStyles()): boolean =>
  styles.some(style => Object.values(style.images).includes(id));

/** マイスタイルはレイアウトを閉じたあとも利用できる。 */
export const getStyles = (): KeyStyle[] => readStyles().keyStyles;

/** スタイルと新しい画像レコードを一括で反映し、現在のレイアウトを維持する。 */
export const registerStyle = (style: KeyStyle, added: LayoutItemImage[]) => {
  const current = readStyles();
  const images = joinImages([...store.get("images"), ...added], current.images);
  styles().store = styleFile([...current.keyStyles, style], images);
  expectsStyles = true;
};

/** 同じ ID の新旧レイアウトを1件として更新する。 */
export const setLayout = (layout: LayoutData): void => {
  const data = getStore();
  assertImages(layout, data.images);
  const index = data.layouts.findIndex(item => item.id === layout.id);
  if (index === -1) data.layouts.push(layout);
  else data.layouts[index] = layout;
  save(data);
};

/** 通常レイアウトを削除したときも、残りの並びを維持する。 */
export const deleteLayout = (id: string): void => {
  const data = getStore();
  const index = data.layouts.findIndex(item => item.id === id);
  if (index === -1) return;
  data.layouts.splice(index, 1);
  save(data);
};

/** 画像の配信時には全レイアウトを復元しない。 */
export const getImages = (): LayoutItemImage[] => joinImages(store.get("images"), readStyles().images);

/** 保存名と区別して、元の画像名をライブラリ内だけに残す。 */
export const createImage = (id: string, fileName: string, label?: string) => {
  const images = store.get("images");
  images.push({ id, fileName, ...(label ? { label } : {}) });
  store.set("images", images);
};

export const setImages = (images: ConfigSchema["images"]) => {
  store.set("images", images);
};
