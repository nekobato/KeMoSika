<script setup lang="ts">
import type {
  KeyboardKeyData,
  KeyboardKeyImageState,
  LayoutData,
  LayoutItemData,
  MouseData,
} from "@shared/types";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import Moveable, {
  OnClickGroup,
  OnDrag,
  OnDragEnd,
  OnDragGroup,
  OnDragStart,
  OnRotate,
  OnRotateEnd,
  OnRotateGroup,
  OnRotateGroupEnd,
} from "vue3-moveable";
import Selecto from "vue3-selecto";
import KeyboardButton from "../components/KeyboardButton.vue";
import ConfigLayout from "../components/layouts/ConfigLayout.vue";
import LayerPanel from "../components/pages/edit/LayerPanel.vue";
import KeyboardKeyConfig from "../components/pages/config/KeyboardKeyConfig.vue";
import MouseConfig from "../components/pages/config/MouseConfig.vue";
import LayoutConfig from "../components/pages/config/LayoutConfig.vue";
import { useStore } from "../store";
import Header from "@/components/Header.vue";
import Mouse from "@/components/Mouse.vue";
import { useRoute } from "vue-router";
import type { UploadRequestHandler } from "element-plus";
import FloatActions from "@/components/FloatActions/FloatActions.vue";
import ImageList from "@/components/pages/config/ImageList.vue";
import type {
  ImageSelectionPayload,
  ImageSelectionTarget,
  InputImageType,
} from "@/types/app";
import { useEditLayout } from "@/composables/edit/useEditLayout";
import { useEditItemByKey } from "@/composables/edit/useEditItemByKey";
import { showErrorMessage } from "@/services/message";
import router from "@/router";
import { createLayoutBackgroundStyle } from "@/utils/layoutBackground";
import { replaceKeyImage } from "@shared/keyAppearance";
import { getLayerItemLabel, type LayerSelectionRequest } from "@/utils/layerOrder";

const route = useRoute();
const store = useStore();
const { addKey, addMouse } = useEditLayout();
const { updateItemByKey } = useEditItemByKey();
const activeKeyIndexes = ref<number[]>([]);
const asideTab = ref<"layers" | "settings">("settings");
const imageDetail = ref<KeyboardKeyImageState>();
const properties = ref<HTMLElement>();
const backButton = ref<HTMLButtonElement>();
let appearanceScroll = 0;
const hiddenItemIds = ref<string[]>([]);
const imageSelectionTarget = ref<ImageSelectionTarget>();
const previewRef = ref<HTMLDivElement>();
const moveableRef = ref<Moveable>();
const selectoRef = ref<Selecto>();
const showImageDialog = ref(false);
const canvasPadding = 2400;
const panThreshold = 4;

type CanvasPanState = {
  pointerId: number;
  startX: number;
  startY: number;
  scrollLeft: number;
  scrollTop: number;
  hasMoved: boolean;
};

const canvasPanState = ref<CanvasPanState | null>(null);
const shouldSuppressGroundClick = ref(false);
const isCanvasPanning = computed(() => Boolean(canvasPanState.value));

const layout = computed<LayoutData | undefined>(() =>
  store.$state.layouts.find((layout) => layout.id === route.params.layoutId),
);
const items = computed(() => (layout.value ? layout.value.keys : []));
const itemsCount = computed(() => (items.value ? items.value.length : 0));
const selectedItemsCount = computed(() => activeKeyIndexes.value.length);
const selectedItemIds = computed(() =>
  activeKeyIndexes.value
    .map((index) => items.value[index]?.id)
    .filter((id): id is string => Boolean(id)),
);
const itemIdSelectors = computed(() =>
  activeKeyIndexes.value
    .map((index) => items.value?.[index])
    .filter(
      (item): item is LayoutItemData =>
        Boolean(item) && !hiddenItemIds.value.includes(item?.id ?? ""),
    )
    .map((item) => `#layout-area .configurable#${CSS.escape(item.id)}`),
);

const layoutStyle = computed(() => {
  return {
    width: `${layout.value?.width}px`,
    height: `${layout.value?.height}px`,
    ...createLayoutBackgroundStyle(layout.value?.background),
  };
});

const canvasStyle = computed(() => {
  return {
    width: `${(layout.value?.width ?? 0) + canvasPadding * 2}px`,
    height: `${(layout.value?.height ?? 0) + canvasPadding * 2}px`,
  };
});

const layoutPlacementStyle = computed(() => {
  return {
    left: `${canvasPadding}px`,
    top: `${canvasPadding}px`,
  };
});

const layoutSizeLabel = computed(() =>
  layout.value ? `${layout.value.width} × ${layout.value.height}` : "",
);

const selectionStatusLabel = computed(() =>
  selectedItemsCount.value > 0
    ? `${selectedItemsCount.value}個選択中`
    : `${itemsCount.value}要素`,
);

/**
 * Opens the image library as a standalone upload/browse surface.
 */
const addPicture = () => {
  imageSelectionTarget.value = undefined;
  showImageDialog.value = true;
};

const isConnectedTarget = (target?: Element | null): target is Element =>
  Boolean(target && target.isConnected);

/**
 * Scrolls the edit viewport so that the layout center starts at viewport center.
 */
const centerPreview = () => {
  const preview = previewRef.value;
  const layoutEl = document.getElementById("layout-area");

  if (!preview || !layoutEl) return;

  const scrollX =
    layoutEl.offsetLeft + layoutEl.offsetWidth / 2 - preview.clientWidth / 2;
  const scrollY =
    layoutEl.offsetTop + layoutEl.offsetHeight / 2 - preview.clientHeight / 2;

  preview.scrollLeft = Math.max(0, scrollX);
  preview.scrollTop = Math.max(0, scrollY);
};

/**
 * Clears the current item selection and refreshes Moveable/Selecto frames.
 */
const clearSelection = () => {
  asideTab.value = "settings";
  activeKeyIndexes.value = [];
  updateSelectionFrame();
};

/**
 * Returns whether a pointer target belongs to item editing controls.
 */
const isEditorControlTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;

  return Boolean(
    target.closest(
      ".configurable, [class*='moveable'], [class*='selecto'], button, input, textarea, select, a, [contenteditable='true']",
    ),
  );
};

/**
 * Returns whether a key event came from an interactive control rather than a
 * selectable canvas item. Keyboard items render as buttons, so configurable
 * elements remain eligible for editor shortcuts.
 */
const isShortcutControlTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest(".configurable")) return false;

  return Boolean(
    target.closest("button, input, textarea, select, a, [contenteditable='true']"),
  );
};

/**
 * Stops the active canvas pan operation and releases pointer listeners.
 */
const stopCanvasPan = (event?: PointerEvent) => {
  const preview = previewRef.value;
  const state = canvasPanState.value;

  if (preview) {
    preview.removeEventListener("pointermove", onCanvasPointerMove);
    preview.removeEventListener("pointerup", onCanvasPointerUp);
    preview.removeEventListener("pointercancel", onCanvasPointerCancel);

    if (state && preview.hasPointerCapture(state.pointerId)) {
      preview.releasePointerCapture(state.pointerId);
    }
  }

  if (event && state && !state.hasMoved) {
    clearSelection();
  }

  if (state?.hasMoved) {
    shouldSuppressGroundClick.value = true;
  }

  canvasPanState.value = null;
};

/**
 * Starts panning the large edit canvas from an empty canvas/background area.
 */
const onCanvasPointerDown = (event: PointerEvent) => {
  const preview = previewRef.value;
  if (!preview || event.button !== 0 || !event.isPrimary) return;
  if (isEditorControlTarget(event.target)) return;

  event.preventDefault();
  event.stopPropagation();

  canvasPanState.value = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    scrollLeft: preview.scrollLeft,
    scrollTop: preview.scrollTop,
    hasMoved: false,
  };

  preview.setPointerCapture(event.pointerId);
  preview.addEventListener("pointermove", onCanvasPointerMove);
  preview.addEventListener("pointerup", onCanvasPointerUp);
  preview.addEventListener("pointercancel", onCanvasPointerCancel);
};

/**
 * Applies scroll deltas while the user drags the canvas.
 */
const onCanvasPointerMove = (event: PointerEvent) => {
  const preview = previewRef.value;
  const state = canvasPanState.value;
  if (!preview || !state || state.pointerId !== event.pointerId) return;

  const deltaX = event.clientX - state.startX;
  const deltaY = event.clientY - state.startY;
  if (!state.hasMoved && Math.hypot(deltaX, deltaY) >= panThreshold) {
    state.hasMoved = true;
  }

  preview.scrollLeft = state.scrollLeft - deltaX;
  preview.scrollTop = state.scrollTop - deltaY;
};

/**
 * Ends canvas panning after pointer release.
 */
const onCanvasPointerUp = (event: PointerEvent) => {
  stopCanvasPan(event);
};

/**
 * Cancels canvas panning if the pointer stream is interrupted.
 */
const onCanvasPointerCancel = () => {
  stopCanvasPan();
};

const updateSelectionFrame = () => {
  nextTick(() => {
    const targets = activeKeyIndexes.value
      .map((index) => items.value?.[index])
      .filter(
        (item): item is LayoutItemData =>
          Boolean(item) && !hiddenItemIds.value.includes(item?.id ?? ""),
      )
      .map((item) => previewRef.value?.querySelector<HTMLElement>(`.configurable#${CSS.escape(item.id)}`))
      .filter((el): el is HTMLElement => Boolean(el));

    moveableRef.value?.updateSelectors();
    moveableRef.value?.updateRect();
    selectoRef.value?.setSelectedTargets(targets);
  });
};

const isItemHidden = (itemId: string): boolean =>
  hiddenItemIds.value.includes(itemId);

const onSelectLayerItem = ({
  itemId,
  additive,
  range,
}: LayerSelectionRequest): void => {
  const itemIndex = items.value.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) return;

  if (range && activeKeyIndexes.value.length > 0) {
    const layerItems = [...items.value].reverse();
    const anchorId = items.value[activeKeyIndexes.value[0]]?.id;
    const anchorIndex = layerItems.findIndex((item) => item.id === anchorId);
    const targetIndex = layerItems.findIndex((item) => item.id === itemId);

    if (anchorIndex >= 0 && targetIndex >= 0) {
      const start = Math.min(anchorIndex, targetIndex);
      const end = Math.max(anchorIndex, targetIndex);
      const rangeIds = new Set(
        layerItems.slice(start, end + 1).map((item) => item.id),
      );
      activeKeyIndexes.value = items.value
        .map((item, index) => (rangeIds.has(item.id) ? index : -1))
        .filter((index) => index >= 0);
      updateSelectionFrame();
      return;
    }
  }

  if (additive) {
    activeKeyIndexes.value = activeKeyIndexes.value.includes(itemIndex)
      ? activeKeyIndexes.value.filter((index) => index !== itemIndex)
      : [...activeKeyIndexes.value, itemIndex].sort((a, b) => a - b);
  } else {
    activeKeyIndexes.value = [itemIndex];
  }

  updateSelectionFrame();
};

const onToggleLayerVisibility = (itemId: string): void => {
  hiddenItemIds.value = hiddenItemIds.value.includes(itemId)
    ? hiddenItemIds.value.filter((id) => id !== itemId)
    : [...hiddenItemIds.value, itemId];
  updateSelectionFrame();
};

const onReorderLayers = async (orderedItemIds: string[]): Promise<void> => {
  if (!layout.value) return;

  const selection = [...selectedItemIds.value];
  await store.reorderItems(layout.value.id, orderedItemIds);
  activeKeyIndexes.value = selection
    .map((itemId) => items.value.findIndex((item) => item.id === itemId))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b);
  updateSelectionFrame();
};

const selectedItemHead = computed(() =>
  items.value?.length ? items.value[activeKeyIndexes.value[0]] : undefined,
);

const selectedKeyHead = computed(() => {
  return selectedItemHead.value?.type === "key"
    ? (selectedItemHead.value as KeyboardKeyData)
    : undefined;
});

const selectedMouseHead = computed(() => {
  return selectedItemHead.value?.type === "mouse"
    ? (selectedItemHead.value as MouseData)
    : undefined;
});

const asidePanelTitle = computed(() => {
  if (asideTab.value === "layers") return layout.value?.name;
  if (imageDetail.value) return imageDetail.value === "keyDefault" ? "通常画像" : "押下画像";
  return selectedItemHead.value ? getLayerItemLabel(selectedItemHead.value) : "レイアウト";
});

/** 詳細を開いた位置を覚え、戻る操作で同じ画像行へフォーカスする。 */
const setImageDetail = async (state?: KeyboardKeyImageState): Promise<void> => {
  const previous = imageDetail.value;
  if (state) appearanceScroll = properties.value?.scrollTop ?? 0;
  imageDetail.value = state;
  await nextTick();
  const pane = properties.value;
  if (!pane) return;
  pane.scrollTop = state ? 0 : appearanceScroll;
  if (state) backButton.value?.focus();
  else pane.querySelector<HTMLButtonElement>(`[data-detail="${previous}"]`)?.focus({ preventScroll: true });
};

watch([asideTab, () => selectedItemHead.value?.id, selectedItemsCount], () => {
  imageDetail.value = undefined;
  if (properties.value) properties.value.scrollTop = 0;
});

const imageLabels: Partial<Record<InputImageType, string>> = {
  keyDefault: "通常画像", keyActive: "押下画像", mouseDefault: "本体画像",
  ring: "リング画像", pointer: "ポインター画像",
  leftActive: "左ボタンの画像", rightActive: "右ボタンの画像", middleActive: "中ボタンの画像",
  x1Active: "X1の画像", x2Active: "X2の画像",
};
const imageDialogTitle = computed(() => {
  const target = imageSelectionTarget.value;
  if (!target) return "画像ライブラリ";
  if (target.kind === "layout-background") return "背景画像を選択";
  return `${imageLabels[target.type] ?? "画像"}を選択`;
});

const onClickGroup = (e: OnClickGroup) => {
  selectoRef.value?.clickTarget(e.inputEvent, e.inputTarget);
};

const onClickGround = (e: MouseEvent) => {
  if (shouldSuppressGroundClick.value) {
    shouldSuppressGroundClick.value = false;
    return;
  }

  if (
    e.target === previewRef.value ||
    (e.target instanceof HTMLElement &&
      (e.target.classList.contains("editor-canvas") ||
        e.target.id === "layout-area"))
  ) {
    clearSelection();
  }
};

const onDrag = (e: OnDrag) => {
  if (!isConnectedTarget(e.target)) return;
  const item = items.value?.find((item) => item.id === e.target.id);
  if (item) {
    item.x = e.left;
    item.y = e.top;
  }
};

const onDragStart = (e: OnDragStart) => {
  if (!isConnectedTarget(e.target)) return;
  const item = items.value?.find((item) => item.id === e.target.id);
  if (item) {
    // item.isModifying = true;
  }
};

const onDragEnd = (e: OnDragEnd) => {
  if (!isConnectedTarget(e.target)) return;
  const item = items.value?.find((item) => item.id === e.target.id);

  if (item && layout.value) {
    store.updateItem(layout.value.id, item);
  }
};

const onDragGroup = (e: OnDragGroup) => {
  e.events.forEach((ev: any) => {
    if (!isConnectedTarget(ev.target)) return;
    const item = items.value?.find((item) => item.id === ev.target.id);
    if (item) {
      item.x = ev.left;
      item.y = ev.top;
    }
  });
};

const setRotation = (targetId: string, rotation: number) => {
  const target = items.value?.find((item) => item.id === targetId);
  if (target) {
    target.rotation = rotation;
  }
};

const persistRotation = async (targetIds: string[]) => {
  if (!layout.value) return;
  const layoutId = layout.value.id;
  const uniqueIds = Array.from(new Set(targetIds));
  await Promise.all(
    uniqueIds.map(async (id) => {
      const target = items.value?.find((item) => item.id === id);
      if (target) {
        await store.updateItem(layoutId, { ...target });
      }
    }),
  );
};

const onRotate = (e: OnRotate) => {
  if (!isConnectedTarget(e.target)) return;
  e.inputEvent.preventDefault();
  setRotation(e.target.id, e.rotation);
};

const onRotateGroup = (e: OnRotateGroup) => {
  e.events.forEach((ev) => {
    setRotation(ev.target.id, ev.rotation);
  });
};

const onRotateEnd = async (e: OnRotateEnd) => {
  if (!isConnectedTarget(e.target)) return;
  await persistRotation([e.target.id]);
};

const onRotateGroupEnd = async (e: OnRotateGroupEnd) => {
  const ids = e.events.map((ev) => ev.target.id);
  await persistRotation(ids);
};

const onSelectEnd = (e: any) => {
  if (e.isDragStartEnd) {
    e.inputEvent.preventDefault();
    moveableRef.value?.waitToChangeTarget().then(() => {
      moveableRef.value?.dragStart(e.inputEvent);
    });
  }

  const selected: HTMLDivElement[] = e.selected;
  const selectedItems = items.value?.filter((item) =>
    selected.some((el) => el.id === item.id),
  );

  if (selectedItems?.length) {
    asideTab.value = "settings";
    activeKeyIndexes.value = selectedItems
      .map((item) => items.value?.indexOf(item))
      .filter((item) => item !== undefined);
    updateSelectionFrame();
  }
};

const onChangeInput = (keyData: LayoutItemData) => {
  if (layout.value) {
    store.updateItem(layout.value.id, keyData);
    updateSelectionFrame();
  }
};

const onChangeLayout = (layout: LayoutData) => {
  store.updateLayout(layout);
};

/**
 * Deletes the current layout after user confirmation and returns to the list.
 */
const onDeleteLayout = async () => {
  if (!layout.value) return;
  const layoutIndex = store.$state.layouts.findIndex(
    (item) => item.id === layout.value?.id,
  );
  if (layoutIndex < 0) return;
  const layoutName = layout.value.name?.trim() || "このレイアウト";
  const confirmed = window.confirm(`「${layoutName}」を削除しますか？`);
  if (!confirmed) return;
  await store.deleteLayout(layoutIndex);
  await router.replace({ name: "Index" });
};

const onKeyDown = (e: KeyboardEvent) => {
  if (showImageDialog.value || isShortcutControlTarget(e.target)) return;

  e.preventDefault();
  const { shouldUpdateRect } = updateItemByKey(
    {
      key: e.key,
      shiftKey: e.shiftKey,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
    },
    activeKeyIndexes,
  );

  if (shouldUpdateRect) {
    updateSelectionFrame();
  }
};

const openImageDialog = (type: InputImageType) => {
  if (!selectedItemHead.value) return;

  if ((type === "keyDefault" || type === "keyActive") &&
      selectedKeyHead.value?.appearance?.nineSlice?.[type] &&
      !window.confirm("画像を変更すると、この画像の9-slice設定がリセットされます。変更しますか？")) return;
  imageSelectionTarget.value = {
    kind: "item",
    itemId: selectedItemHead.value.id,
    type,
  };
  showImageDialog.value = true;
};

const openLayoutBackgroundImageDialog = (): void => {
  if (!layout.value) return;

  imageSelectionTarget.value = {
    kind: "layout-background",
    layoutId: layout.value.id,
  };
  showImageDialog.value = true;
};

const onSelectImage = async ({
  target,
  imageId,
}: ImageSelectionPayload): Promise<void> => {
  if (target.kind === "layout-background") {
    const targetLayout = store.$state.layouts.find(
      (layout) => layout.id === target.layoutId,
    );
    if (targetLayout) {
      await store.updateLayout({
        ...targetLayout,
        background: {
          ...targetLayout.background,
          image: imageId,
        },
      });
    }
    showImageDialog.value = false;
    imageSelectionTarget.value = undefined;
    return;
  }

  const { itemId, type } = target;
  const item = items.value?.find((item) => item.id === itemId);
  if (item) {
    if (item.type === "key") {
      const keyItem = item as KeyboardKeyData;
      if (type === "keyDefault" || type === "keyActive") {
        Object.assign(keyItem, replaceKeyImage(keyItem, type, imageId));
      }
    } else if (item.type === "mouse") {
      const mouseItem = item as MouseData;
      if (!mouseItem.ring) {
        mouseItem.ring = {
          size: Math.max(mouseItem.width, mouseItem.height),
          color: "#ffffff",
          images: {
            ring: "",
            pointer: "",
          },
        };
      }
      mouseItem.buttonOverlays = {
        left: mouseItem.buttonOverlays?.left ?? { default: "", active: "" },
        right: mouseItem.buttonOverlays?.right ?? { default: "", active: "" },
        middle: mouseItem.buttonOverlays?.middle ?? {
          default: "",
          active: "",
        },
        x1: mouseItem.buttonOverlays?.x1 ?? { default: "", active: "" },
        x2: mouseItem.buttonOverlays?.x2 ?? { default: "", active: "" },
      };
      if (
        type === "mouseDefault" ||
        type === "mouseLeftClick" ||
        type === "mouseMiddleClick" ||
        type === "mouseRightClick" ||
        type === "mouseScrollUp" ||
        type === "mouseScrollDown"
      ) {
        mouseItem.images[type] = imageId;
      } else if (type === "ring") {
        mouseItem.ring.images.ring = imageId;
      } else if (type === "pointer") {
        mouseItem.ring.images.pointer = imageId;
      } else if (type === "leftDefault") {
        mouseItem.buttonOverlays.left.default = imageId;
      } else if (type === "leftActive") {
        mouseItem.buttonOverlays.left.active = imageId;
      } else if (type === "rightDefault") {
        mouseItem.buttonOverlays.right.default = imageId;
      } else if (type === "rightActive") {
        mouseItem.buttonOverlays.right.active = imageId;
      } else if (type === "middleDefault") {
        mouseItem.buttonOverlays.middle.default = imageId;
      } else if (type === "middleActive") {
        mouseItem.buttonOverlays.middle.active = imageId;
      } else if (type === "x1Default") {
        mouseItem.buttonOverlays.x1.default = imageId;
      } else if (type === "x1Active") {
        mouseItem.buttonOverlays.x1.active = imageId;
      } else if (type === "x2Default") {
        mouseItem.buttonOverlays.x2.default = imageId;
      } else if (type === "x2Active") {
        mouseItem.buttonOverlays.x2.active = imageId;
      }
    }
    await store.updateItem(layout.value?.id || "", item);
  }
  showImageDialog.value = false;
  imageSelectionTarget.value = undefined;
};

const onUpdateImages = async () => {
  await store.getImages();
};

const onImageDialogClosed = (): void => {
  imageSelectionTarget.value = undefined;
};

const uploadImage: UploadRequestHandler = async ({ file }) => {
  try {
    const buffer = await file.arrayBuffer();
    await window.kemosikaApi.saveImageBuffer({ buffer });
    await onUpdateImages();
  } catch (error) {
    showErrorMessage({
      title: "画像のアップロードに失敗しました",
      detail:
        error instanceof Error ? error.message : "画像を保存できませんでした。",
    });
    throw error;
  }
};

watch(itemsCount, async () => {
  const itemIds = new Set(items.value.map((item) => item.id));
  hiddenItemIds.value = hiddenItemIds.value.filter((id) => itemIds.has(id));
  updateSelectionFrame();
});

watch(
  () => layout.value?.id,
  () => {
    hiddenItemIds.value = [];
  },
);

onMounted(async () => {
  document.addEventListener("keydown", onKeyDown);

  if (route.params.layoutId) {
    const activeLayoutIndex = store.$state.layouts.findIndex(
      (layout) => layout.id === route.params.layoutId,
    );

    if (activeLayoutIndex === -1) {
      router.replace({ name: "home" });
      return;
    }

    store.changeActiveLayout(activeLayoutIndex);
  }

  await nextTick();
  centerPreview();
});

onUnmounted(() => {
  document.removeEventListener("keydown", onKeyDown);
  stopCanvasPan();
});
</script>

<template>
  <ConfigLayout>
    <template #header>
      <Header />
    </template>
    <template #main>
      <main class="edit-main" @click="onClickGround">
        <div class="canvas-status" v-if="layout">
          <strong class="canvas-status-name">{{ layout.name }}</strong>
          <span class="canvas-status-meta">{{ layoutSizeLabel }} · {{ selectionStatusLabel }}</span>
        </div>
        <div
          class="preview"
          :class="{ 'is-panning': isCanvasPanning }"
          ref="previewRef"
          v-if="layout"
          @pointerdown.capture="onCanvasPointerDown"
        >
          <div class="editor-canvas" :style="canvasStyle">
            <div
              id="layout-area"
              data-testid="layout-edit-area"
              class="container"
              :style="[layoutStyle, layoutPlacementStyle]"
              @click="onClickGround"
            >
              <template v-for="item in items" :key="item.id">
                <KeyboardButton
                  v-if="item.type === 'key'"
                  v-show="!isItemHidden(item.id)"
                  class="configurable"
                  :id="item.id"
                  :key-data="item"
                />
                <Mouse
                  v-else
                  v-show="!isItemHidden(item.id)"
                  class="configurable"
                  :id="item.id"
                  :data="item"
                />
              </template>
              <Moveable
                ref="moveableRef"
                :target="itemIdSelectors"
                :draggable="true"
                :scalable="false"
                :rotatable="true"
                :roundable="false"
                :snappable="true"
                :origin="false"
                :element-guidelines="itemIdSelectors"
                :stop-propagation="true"
                :throttle-rotate="1"
                :throttle-drag="1"
                @click-group="onClickGroup"
                @drag="onDrag"
                @drag-group="onDragGroup"
                @drag-start="onDragStart"
                @drag-end="onDragEnd"
                @rotate="onRotate"
                @rotate-group="onRotateGroup"
                @rotate-end="onRotateEnd"
                @rotate-group-end="onRotateGroupEnd"
              />
              <Selecto
                ref="selectoRef"
                :container="previewRef"
                :drag-container="previewRef"
                :selectable-targets="['#layout-area .configurable']"
                :selectBy-click="true"
                :select-from-inside="false"
                :continue-select="false"
                :toggle-continue-select="['shift']"
                @select-end="onSelectEnd"
              />
            </div>
          </div>
        </div>
      </main>
      <FloatActions class="editor-tools">
        <ElButtonGroup class="edit-action-bar" aria-label="Editor Actions">
          <ElButton
            class="float-action-button"
            data-testid="edit-add-key-button"
            @click="addKey"
            aria-label="Add Key"
          >
            <img src="@/assets/inspector/keyMuted.svg?url" alt="" />
            <span class="action-label">キー追加</span>
          </ElButton>
          <ElButton
            class="float-action-button"
            data-testid="edit-add-mouse-button"
            @click="addMouse"
            aria-label="Add Mouse"
          >
            <img src="@/assets/inspector/mouseMuted.svg?url" alt="" />
            <span class="action-label">マウス追加</span>
          </ElButton>
          <ElButton
            class="float-action-button"
            data-testid="edit-add-picture-button"
            @click="addPicture"
            aria-label="画像ライブラリ"
          >
            <img src="@/assets/inspector/img.svg?url" alt="" />
            <span class="action-label">画像ライブラリ</span>
          </ElButton>
        </ElButtonGroup>
      </FloatActions>
    </template>
    <template #aside>
      <aside class="inspector edit-aside" @keydown.stop>
        <div class="aside-tabs" role="group" aria-label="編集パネル">
          <button type="button" :aria-pressed="asideTab === 'layers'" @click="asideTab = 'layers'">レイヤー</button>
          <button type="button" :aria-pressed="asideTab === 'settings'" @click="asideTab = 'settings'">プロパティ</button>
        </div>
        <div v-if="layout" class="aside-header">
          <template v-if="asideTab === 'settings'">
            <button v-if="imageDetail" ref="backButton" class="panel-action" type="button"
              aria-label="外観に戻る" @click="setImageDetail()">
              <img src="@/assets/inspector/back.svg?url" alt="" />
            </button>
            <img v-else-if="selectedKeyHead" src="@/assets/inspector/key.svg?url" alt="" />
            <img v-else-if="selectedMouseHead" src="@/assets/inspector/mouse.svg?url" alt="" />
            <img v-else src="@/assets/inspector/frame.svg?url" alt="" />
          </template>
          <span class="aside-title" :title="asidePanelTitle">{{ asidePanelTitle }}</span>
          <span v-if="asideTab === 'layers'" class="panel-note panel-end">{{ itemsCount }} 要素</span>
          <button v-else-if="imageDetail" type="button" class="panel-action panel-end panel-note"
            @click="openImageDialog(imageDetail)">変更</button>
          <span v-else-if="selectedItemsCount > 1" class="panel-note panel-end">
            {{ selectedItemsCount }}個選択中・この1件を編集
          </span>
          <ElDropdown v-else-if="!selectedItemHead" trigger="click" placement="bottom-end"
            class="panel-end" popper-class="inspector-layout-menu" @command="onDeleteLayout">
            <button type="button" aria-label="レイアウトの操作" class="panel-action">
              <img src="@/assets/inspector/dots.svg?url" alt="" />
            </button>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem command="delete">レイアウトを削除…</ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
        <LayerPanel v-if="asideTab === 'layers'" :items="items" :selected-item-ids="selectedItemIds"
          :hidden-item-ids="hiddenItemIds" @select="onSelectLayerItem"
          @toggle-visibility="onToggleLayerVisibility" @reorder="onReorderLayers" />
        <div v-else ref="properties" class="aside-content">
          <KeyboardKeyConfig v-if="selectedKeyHead" :key="selectedKeyHead.id" :key-data="selectedKeyHead"
            :detail="imageDetail" @open-detail="setImageDetail" @change="onChangeInput" @open-image-dialog="openImageDialog" />
          <MouseConfig v-else-if="selectedMouseHead" :key="selectedMouseHead.id" :mouse-data="selectedMouseHead"
            @change="onChangeInput" @open-image-dialog="openImageDialog" />
          <LayoutConfig v-else-if="layout" :layout="layout" @change="onChangeLayout"
            @open-image-dialog="openLayoutBackgroundImageDialog" />
        </div>
      </aside>
    </template>
    <template #dialog>
      <ElDialog
        v-model="showImageDialog"
        :close-on-click-modal="false"
        :z-index="5000"
        append-to-body
        class="inspector-library"
        width="min(736px, calc(100vw - 48px))"
        @closed="onImageDialogClosed"
      >
        <template #header>
          <div class="image-dialog-header">
            <span class="image-dialog-title">{{ imageDialogTitle }}</span>
            <ElUpload
              class="image-dialog-upload"
              accept="image/*"
              action="#"
              :show-file-list="false"
              :http-request="uploadImage"
            >
              <ElButton size="small">アップロード</ElButton>
            </ElUpload>
          </div>
        </template>
        <ImageList
          @select="onSelectImage"
          @update="onUpdateImages"
          :target="imageSelectionTarget"
          :images="store.$state.images"
        />
      </ElDialog>
    </template>
  </ConfigLayout>
</template>

<style scoped lang="scss">
.edit-main {
  position: relative;
  width: 100%;
  height: 100%;
}

.canvas-status {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100% - 32px);
  padding: 6px;
  color: #f4f6f8;
  pointer-events: none;
  background: rgba(25, 25, 25, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 8px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
  backdrop-filter: blur(12px);
}

.canvas-status-name {
  max-width: 220px;
  overflow: hidden;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.canvas-status-meta {
  flex: 0 0 auto;
  color: var(--kmsk-text-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
}

.preview {
  position: relative;
  width: 100%;
  height: 100%;
  background-color: #c9ccd2;
  overflow: scroll;
  cursor: default;
  overscroll-behavior: contain;

  &.is-panning {
    cursor: default;
    user-select: none;
  }
}
.editor-canvas {
  position: relative;
  min-width: 100%;
  min-height: 100%;
  background-color: #d0d3d8;
}
.editor-tools {
  left: calc((100% - 336px) / 2);
  width: 400px;
  justify-content: center;
  background: #202225;
  border: 0;
  :deep(.edit-action-bar .float-action-button) {
    border: 0;
    background: transparent;
    &:hover { background: #ffffff0f; }
    span { display: inline-flex; align-items: center; gap: 8px; }
  }
}
.edit-aside {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.aside-tabs, .aside-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
  height: 40px;
  flex: none;
  border-bottom: 1px solid var(--panel-line);
  font-size: 13px;
  font-weight: 700;
}
.aside-tabs {
  gap: 20px;
  button {
    background: transparent;
    padding: 0;
    height: 100%;
    border: 0;
    color: var(--panel-muted);
    font-size: 12px;
    &:hover, &[aria-pressed="true"] { color: var(--panel-text); }
    &[aria-pressed="true"] { box-shadow: inset 0 -2px var(--kmsk-accent); }
  }
}
.aside-title {
  min-width: 0;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.aside-content { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: thin; }
.container {
  position: absolute;
  background-color: var(--layout-background-color, #252525);
  background-image: var(--layout-background-image, none);
  background-repeat: no-repeat;
  background-position: center;
  background-size: 100% 100%;
  box-shadow:
    0 20px 48px rgba(0, 0, 0, 0.24),
    0 0 0 1px rgba(255, 255, 255, 0.18);
}
.configurable {
  cursor: grab;
}
.image-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.image-dialog-title {
  color: #f3f4f5;
  font-size: 1rem;
  font-weight: 600;
}

</style>
