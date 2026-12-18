import { defineStore } from "pinia";
import {
  LayoutData,
  LayoutItemData,
  LayoutItemImage,
  MouseData,
  KeyboardKeyData,
  KeyActivationMode
} from "@shared/types";
import { computed, ref } from "vue";
import { useEditSession } from "./composables/edit/useEditSession";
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
  if (item.type === "decoration") return { ...item };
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
  const activeId = ref<string>();
  const layouts = ref<LayoutData[]>([]);
  const images = ref<LayoutItemImage[]>([]);
  const builtinLayoutTree = builtInLayoutTree;
  const activeLayout = computed(() => layouts.value.find(layout => layout.id === activeId.value));
  const session = useEditSession(layout => window.kemosikaApi.saveLayout(layout));

  /** 起動とホームでの読込後にだけ永続データを取得する。 */
  const init = async (): Promise<void> => {
    if (activeId.value) return;
    const config = await window.kemosikaApi.getConfig();
    if (activeId.value) return;
    layouts.value = (config.layouts ?? []).map(normalizeLayout);
    images.value = config.images ?? [];
  };

  /** 別窓の Pinia では表示対象1件だけを正規化する。編集用の履歴には触らない。 */
  const displaySaved = (layout?: LayoutData): void => {
    if (!activeId.value) layouts.value = layout ? [normalizeLayout(layout)] : [];
  };

  /** URL の ID で1件を確定し、他のレイアウトの履歴を切り離す。 */
  const beginEdit = (id: string): boolean => {
    const layout = layouts.value.find(entry => entry.id === id);
    if (!layout || !session.begin(layout)) return false;
    activeId.value = id;
    return true;
  };

  /** 画面を離れたときにだけ、編集用の状態を解放する。 */
  const endEdit = (): void => {
    if (session.begin()) activeId.value = undefined;
  };

  /** 保存に成功した新規レイアウトだけを一覧に追加する。 */
  const addLayout = async (template?: LayoutData, name?: string): Promise<LayoutData> => {
    const layout = createLayoutFromTemplate(template, name);
    await window.kemosikaApi.saveLayout(toRawDeep(layout));
    layouts.value.push(layout);
    return layout;
  };

  /** 編集処理を通したレイアウトは既に保存済み。書き出し前は送信中の完了を待つ。 */
  const saveLayout = async (layoutId: string): Promise<void> => {
    if (!layouts.value.some(layout => layout.id === layoutId) || !(await session.flush())) {
      throw new Error("レイアウトを保存できません。編集画面で再試行してください。");
    }
  };

  /** レイアウト全体の削除は履歴に入れず、遅い保存で復活しないようにする。 */
  const deleteLayout = async (id: string): Promise<boolean> => {
    if (id !== activeId.value || !activeLayout.value || !(await session.flush())) return false;
    await window.kemosikaApi.deleteLayout(id);
    layouts.value = layouts.value.filter(entry => entry.id !== id);
    endEdit();
    return true;
  };

  /** 移動、数値変更、整列を確定ごとに一度記録する。 */
  const commitEdits = (id: string): boolean => {
    const layout = activeLayout.value;
    return !!layout && layout.id === id && session.commit(layout);
  };

  /** レイアウト名・背景や一括編集を同じ履歴に記録する。 */
  const updateLayout = (layout: LayoutData): boolean => {
    if (activeId.value !== layout.id) return false;
    const index = layouts.value.findIndex(entry => entry.id === layout.id);
    if (index < 0) return false;
    layouts.value[index] = layout;
    return commitEdits(layout.id);
  };

  /** 単体とセットの追加を同じ規則で検証・確定する。 */
  const addItems = (id: string, items: LayoutItemData[]): boolean => {
    const layout = activeLayout.value;
    if (!layout || layout.id !== id || !items.length) return false;
    const ids = new Set([...layout.keys, ...items].map(item => item.id));
    if (ids.size !== layout.keys.length + items.length) return false;
    layout.keys.push(...items.map(normalizeLayoutItem));
    return commitEdits(id);
  };

  /** 1個の追加も複数追加と同じ単位で保存する。 */
  const addItem = (id: string, item: LayoutItemData): boolean => addItems(id, [item]);

  /** 見つからない ID で末尾の要素を上書きしない。 */
  const updateItem = (id: string, item: LayoutItemData): boolean => {
    const layout = activeLayout.value;
    if (!layout || layout.id !== id) return false;
    const index = layout.keys.findIndex(entry => entry.id === item.id && entry.type === item.type);
    if (index < 0) return false;
    layout.keys[index] = normalizeLayoutItem(item);
    return commitEdits(id);
  };

  /** 選択した ID がすべて現存する場合だけ1回で削除する。 */
  const removeItems = (id: string, itemIds: string[]): boolean => {
    const layout = activeLayout.value;
    if (!layout || layout.id !== id || !itemIds.length) return false;
    const removed = new Set(itemIds);
    const kept = layout.keys.filter(item => !removed.has(item.id));
    if (kept.length + removed.size !== layout.keys.length) return false;
    layout.keys = kept;
    return commitEdits(id);
  };

  /** 欠落や重複のない並び替えだけを反映する。 */
  const reorderItems = (id: string, orderedIds: string[]): boolean => {
    const layout = activeLayout.value;
    if (!layout || layout.id !== id || orderedIds.length !== layout.keys.length) return false;
    const items = new Map(layout.keys.map(item => [item.id, item]));
    if (new Set(orderedIds).size !== items.size || orderedIds.some(key => !items.has(key))) return false;
    if (orderedIds.every((key, i) => key === layout.keys[i].id)) return false;
    layout.keys = orderedIds.map(key => items.get(key)!);
    return commitEdits(id);
  };

  /** 履歴に対応するレイアウトだけを復元して保存する。 */
  const restore = (direction: "undo" | "redo", expected?: number): boolean => {
    const index = layouts.value.findIndex(layout => layout.id === activeId.value);
    if (index < 0) return false;
    const restored = session.restore(direction, expected);
    if (!restored || restored.id !== activeId.value) return false;
    layouts.value[index] = restored;
    return true;
  };

  /** 現在の選択と同じ編集セッション内で取り消す。 */
  const undo = (expected?: number) => restore("undo", expected);
  /** 直近の取り消しをやり直す。 */
  const redo = () => restore("redo");

  const getImages = async () => {
    images.value = await window.kemosikaApi.listImages();
  };

  return {
    layouts,
    images,
    undo,
    redo,
    commitEdits,
    canUndo: session.canUndo,
    canRedo: session.canRedo,
    revision: session.revision,
    saveStatus: session.status,
    saveAdvice: session.advice,
    flush: session.flush,
    retry: session.retry,
    beginEdit,
    endEdit,
    activeLayout,
    init,
    displaySaved,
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
    getImages
  };
});
