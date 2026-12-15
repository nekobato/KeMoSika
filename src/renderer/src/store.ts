import { defineStore } from "pinia";
import {
  LayoutData,
  LayoutItemData,
  LayoutItemImage,
  MouseData,
  KeyboardKeyData,
  KeyActivationMode
} from "@shared/types";
import { computed, ref, toRaw } from "vue";
import { useManualRefHistory } from "@vueuse/core";
import { nanoid } from "nanoid/non-secure";
import { toRawDeep } from "./utils/toRawDeep";
import { builtInLayouts, builtInLayoutTree } from "@/constants/defaultLayouts";
import { DEFAULT_MOUSE_SPEED_SENSITIVITY } from "@/constants/mouseMotion";
import { normalizeKeyboardKeyAppearance } from "@shared/keyAppearance";

const DEFAULT_RING_COLOR = "#ffffff";
const DEFAULT_KEY_ACTIVATION_MODE: KeyActivationMode = "any";
const DEFAULT_BACKGROUND: LayoutData["background"] = {
  color: "#252525",
  image: ""
};

/**
 * Adds a default background for layouts created before background settings.
 */
const ensureBackground = (
  layout: Partial<LayoutData>
): LayoutData["background"] => ({
  color: layout.background?.color ?? DEFAULT_BACKGROUND.color,
  image: layout.background?.image ?? DEFAULT_BACKGROUND.image
});

const ensureMouseRing = (mouse: Partial<MouseData>): MouseData["ring"] => {
  const fallbackSize = Math.max(mouse.width ?? 0, mouse.height ?? 0);
  return {
    size: mouse.ring?.size ?? fallbackSize,
    color: mouse.ring?.color ?? DEFAULT_RING_COLOR,
    speedSensitivity:
      mouse.ring?.speedSensitivity ?? DEFAULT_MOUSE_SPEED_SENSITIVITY,
    images: {
      ring: mouse.ring?.images?.ring ?? "",
      pointer: mouse.ring?.images?.pointer ?? ""
    }
  };
};

const ensureButtonOverlays = (
  mouse: Partial<MouseData>
): MouseData["buttonOverlays"] => ({
  left: {
    default: mouse.buttonOverlays?.left?.default ?? "",
    active: mouse.buttonOverlays?.left?.active ?? ""
  },
  right: {
    default: mouse.buttonOverlays?.right?.default ?? "",
    active: mouse.buttonOverlays?.right?.active ?? ""
  },
  middle: {
    default: mouse.buttonOverlays?.middle?.default ?? "",
    active: mouse.buttonOverlays?.middle?.active ?? ""
  },
  x1: {
    default: mouse.buttonOverlays?.x1?.default ?? "",
    active: mouse.buttonOverlays?.x1?.active ?? ""
  },
  x2: {
    default: mouse.buttonOverlays?.x2?.default ?? "",
    active: mouse.buttonOverlays?.x2?.active ?? ""
  }
});

const normalizeLayoutItem = (item: LayoutItemData): LayoutItemData => {
  if (item.type === "mouse") {
    const mouse = item as MouseData;
    return {
      ...mouse,
      shadow: mouse.shadow ?? true,
      buttonOverlays: ensureButtonOverlays(mouse),
      ring: ensureMouseRing(mouse),
      images: {
        mouseDefault: mouse.images?.mouseDefault ?? "",
        mouseLeftClick: mouse.images?.mouseLeftClick ?? "",
        mouseRightClick: mouse.images?.mouseRightClick ?? "",
        mouseMiddleClick: mouse.images?.mouseMiddleClick ?? "",
        mouseScrollUp: mouse.images?.mouseScrollUp ?? "",
        mouseScrollDown: mouse.images?.mouseScrollDown ?? ""
      }
    };
  }

  const key = item as KeyboardKeyData;
  return {
    ...normalizeKeyboardKeyAppearance(key),
    activationMode: key.activationMode ?? DEFAULT_KEY_ACTIVATION_MODE,
    shadow: key.shadow ?? true
  };
};

const normalizeLayout = (layout: LayoutData): LayoutData => ({
  ...layout,
  background: ensureBackground(layout),
  keys: layout.keys.map((item) => normalizeLayoutItem(item))
});

const createEmptyLayout = (): LayoutData => ({
  id: nanoid(),
  name: "新しいレイアウト",
  width: 800,
  height: 400,
  background: {
    color: "#252525",
    image: ""
  },
  keys: []
});

const createLayoutFromTemplate = (template?: LayoutData, name?: string) => {
  const base = template ? toRawDeep(template) : createEmptyLayout();
  return normalizeLayout({
    ...base,
    id: nanoid(),
    name: name ?? base.name
  } satisfies LayoutData);
};

export const useStore = defineStore("store", () => {
  // $state
  const activeLayoutIndex = ref<number>(0);
  const layouts = ref<LayoutData[]>([]);
  const images = ref<LayoutItemImage[]>([]);
  const builtinLayoutTree = builtInLayoutTree;

  const activeLayout = computed(() => {
    return layouts.value[activeLayoutIndex.value];
  });

  const init = async () => {
    const config = await window.kemosikaApi.getConfig();
    layouts.value = (config.layouts ?? []).map(normalizeLayout);
    images.value = config.images ?? [];

    commit();
  };

  const addLayout = async (template?: LayoutData, name?: string) => {
    const layout = createLayoutFromTemplate(template, name);
    layouts.value.push(layout);
    commit();
    await window.kemosikaApi.saveLayout(toRawDeep(layout));
    return layout;
  };

  const updateLayout = async (layout: LayoutData) => {
    layouts.value[activeLayoutIndex.value] = layout;
    commit();
    saveLayout(layout.id);
  };

  const deleteLayout = async (index: number) => {
    await window.kemosikaApi.deleteLayout(toRaw(layouts.value[index].id));
    init();
  };

  const saveLayout = async (layoutId: string) => {
    const targetLayout = layouts.value.find((layout) => layout.id === layoutId);
    if (!targetLayout) return;
    await window.kemosikaApi.saveLayout(toRawDeep(targetLayout));
  };

  /** 操作途中の変更を1回の履歴と保存にまとめる。 */
  const commitEdits = async (layoutId: string): Promise<void> => {
    commit();
    await saveLayout(layoutId);
  };

  const addItem = async (layoutId: string, key: LayoutItemData) => {
    const targetLayout = layouts.value.find((layout) => layout.id === layoutId);
    if (!targetLayout) return;
    targetLayout.keys.push(normalizeLayoutItem(key));
    commit();
    saveLayout(targetLayout.id);
  };

  /** Adds multiple items as one history entry and one persisted update. */
  const addItems = async (layoutId: string, keys: LayoutItemData[]) => {
    const targetLayout = layouts.value.find((layout) => layout.id === layoutId);
    if (!targetLayout || keys.length === 0) return;
    targetLayout.keys.push(...keys.map(normalizeLayoutItem));
    commit();
    await saveLayout(targetLayout.id);
  };

  const updateItem = async (layoutId: string, key: LayoutItemData) => {
    const targetLayout = layouts.value.find((layout) => layout.id === layoutId);
    if (!targetLayout) return;
    const index = targetLayout.keys.findIndex((k) => k.id === key.id);
    targetLayout.keys.splice(index, 1, normalizeLayoutItem(key));
    commit();
    saveLayout(targetLayout.id);
  };

  const removeItems = async (layoutId: string, keyIndexes: number[]) => {
    const targetLayout = layouts.value.find((layout) => layout.id === layoutId);
    if (!targetLayout) return;
    targetLayout.keys = activeLayout.value.keys.filter(
      (_, index) => !keyIndexes.includes(index)
    );
    commit();
    saveLayout(targetLayout.id);
  };

  /** Replaces the persisted back-to-front item order as one history entry. */
  const reorderItems = async (
    layoutId: string,
    orderedItemIds: string[]
  ): Promise<void> => {
    const targetLayout = layouts.value.find((layout) => layout.id === layoutId);
    if (!targetLayout || orderedItemIds.length !== targetLayout.keys.length) {
      return;
    }

    const itemsById = new Map(
      targetLayout.keys.map((item) => [item.id, item] as const)
    );
    const uniqueItemIds = new Set(orderedItemIds);
    if (
      uniqueItemIds.size !== targetLayout.keys.length ||
      orderedItemIds.some((itemId) => !itemsById.has(itemId))
    ) {
      return;
    }

    if (
      orderedItemIds.every(
        (itemId, index) => itemId === targetLayout.keys[index]?.id
      )
    ) {
      return;
    }

    targetLayout.keys = orderedItemIds.map((itemId) => itemsById.get(itemId)!);
    commit();
    await saveLayout(targetLayout.id);
  };

  const { history, undo, redo, commit, canRedo } = useManualRefHistory(layouts, {
    clone: true,
    capacity: 50
  });

  const changeActiveLayout = (index: number) => {
    activeLayoutIndex.value = index;
  };

  const getImages = async () => {
    images.value = await window.kemosikaApi.listImages();
  };

  return {
    layouts,
    activeLayoutIndex,
    images,
    undo,
    redo,
    commitHistory: commit,
    commitEdits,
    canRedo,
    history,
    activeLayout,
    init,
    addLayout,
    deleteLayout,
    updateLayout,
    builtinLayouts: builtInLayouts,
    builtinLayoutTree,
    saveLayout,
    addItem,
    addItems,
    updateItem,
    removeItems,
    reorderItems,
    changeActiveLayout,
    getImages
  };
});
