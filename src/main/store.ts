import Store, { Schema } from "electron-store";
import { DEFAULT_KEY_IMAGE_RECORDS } from "../shared/imageAssets.ts";
import { MAX_NINE_SLICE_INSET } from "../shared/keyAppearance.ts";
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
};

const schema: Schema<ConfigSchema> = {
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

export const getStore = () => store.store;

export const setStore = (data: ConfigSchema) => (store.store = data);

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
