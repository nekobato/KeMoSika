import Store, { Schema } from "electron-store";
import { DEFAULT_KEY_IMAGE_RECORDS } from "../shared/imageAssets.ts";
import { MAX_NINE_SLICE_INSET } from "../shared/keyAppearance.ts";
import type { KeyStyle } from "../shared/keyStyles";
import type { ConfigData } from "../shared/app-api";
import { LayoutItemData, LayoutItemImage } from "@shared/types";

const mouseSpeedSensitivityRange = { min: 1, max: 100 } as const;

const nineSliceSchema = {
  type: "object" as const,
  properties: Object.fromEntries(["top", "right", "bottom", "left"].map((edge) => [
    edge, { type: "integer", minimum: 0, maximum: MAX_NINE_SLICE_INSET }
  ])),
  required: ["top", "right", "bottom", "left"]
};

type ConfigSchema = {
  layouts: {
    id: string;
    name: string;
    width: number;
    height: number;
    background: {
      color: string;
      image: string;
    };
    keys: LayoutItemData[];
  }[];
  images: LayoutItemImage[];
  keyStyles: KeyStyle[];
};

const schema: Schema<ConfigSchema> = {
  keyStyles: {
    type: "array", default: [],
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
    default: [],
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

export const store = new Store({
  name: "config",
  schema: schema,
  defaults: {
    keyStyles: [],
    layouts: [],
    images: []
  },
  ...(configDirectory ? { cwd: configDirectory } : {})
});

const registeredImages = store.get("images");
const missingDefaultImages = DEFAULT_KEY_IMAGE_RECORDS.filter(
  (image) => !registeredImages.some((registered) => registered.id === image.id)
);
if (missingDefaultImages.length) {
  store.set("images", [...registeredImages, ...missingDefaultImages]);
}

/** 既存のレイアウト API には個人のスタイル一覧を含めない。 */
export const getStore = (): ConfigData => {
  const { images, layouts } = store.store;
  return { images, layouts };
};

/** 古い設定の保存・レイアウト読込からスタイルを上書きさせない。 */
export const setStore = ({ layouts, images }: ConfigData): ConfigData => {
  const keyStyles = getStyles();
  const kept = new Set(images.map(image => image.id));
  for (const asset of store.get("images")) {
    if (!kept.has(asset.id) && styleUses(asset.id, keyStyles)) images = [...images, asset];
  }
  store.store = { layouts, images, keyStyles };
  return { layouts, images };
};

/** 登録済みスタイルの元画像は削除対象から外す。 */
export const styleUses = (id: string, styles = getStyles()): boolean =>
  styles.some(style => Object.values(style.images).includes(id));

/** マイスタイルはレイアウトを閉じたあとも利用できる。 */
export const getStyles = (): KeyStyle[] => store.get("keyStyles");

/** スタイルと新しい画像レコードを一括で反映し、現在のレイアウトを維持する。 */
export const registerStyle = (style: KeyStyle, added: LayoutItemImage[]) => {
  const current = store.store;
  store.store = {
    ...current,
    images: [...current.images, ...added],
    keyStyles: [...current.keyStyles, style]
  };
};

export const setLayouts = (layouts: ConfigSchema["layouts"]) => {
  store.set("layouts", layouts);
};

export const setLayout = (layout: ConfigSchema["layouts"][0]) => {
  const layouts = store.get("layouts");
  const index = layouts.findIndex((item) => item.id === layout.id);
  if (index === -1) {
    layouts.push(layout);
  } else {
    layouts[index] = layout;
  }
  store.set("layouts", layouts);
};

export const deleteLayout = (id: string) => {
  const layouts = store.get("layouts");
  const index = layouts.findIndex((item) => item.id === id);
  if (index > -1) {
    layouts.splice(index, 1);
  }
  store.set("layouts", layouts);
};

/** 保存名と区別して、元の画像名をライブラリ内だけに残す。 */
export const createImage = (id: string, fileName: string, label?: string) => {
  const images = store.get("images");
  images.push({ id, fileName, ...(label ? { label } : {}) });
  store.set("images", images);
};

export const setImages = (images: ConfigSchema["images"]) => {
  store.set("images", images);
};
