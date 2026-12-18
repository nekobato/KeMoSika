<script setup lang="ts">
import type {
  KeyboardKeyData,
  KeyboardKeyImageState,
  LayoutData,
  LayoutItemData,
  LayoutItemImage,
  MouseData,
} from "@shared/types";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import Moveable, {
  OnClickGroup,
  OnDrag,
  OnDragGroup,
  OnResize,
  OnResizeStart,
  OnResizeGroupStart,
  OnResizeGroup,
  OnRotate,
  OnRotateGroup,
} from "vue3-moveable";
import { resizeFromHandle, coordinateLimit, position, wrapRotation } from "@/composables/edit/geometry";
import DecorationImage from "@/components/DecorationImage.vue";
import KeyboardButton from "../components/KeyboardButton.vue";
import ConfigLayout from "../components/layouts/ConfigLayout.vue";
import LayerPanel from "../components/pages/edit/LayerPanel.vue";
import KeyboardKeyConfig from "../components/pages/config/KeyboardKeyConfig.vue";
import MouseConfig from "../components/pages/config/MouseConfig.vue";
import LayoutConfig from "../components/pages/config/LayoutConfig.vue";
import { useStore } from "../store";
import { useEditorExit } from "@/composables/edit/useEditorExit";
import SaveDialog from "@/components/pages/edit/SaveDialog.vue";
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
import { createKeySet, partNames, matchingCap, placeBeside, namedKey, type Part } from "@/composables/edit/parts";
import type { Binding } from "@/composables/edit/keySettings";
import { getActiveKeyboardCodes, isKeyboardKeyActive } from "@/utils/keyActivation";
import { alignmentLine, arrange, type Anchor, type Direction } from "@/composables/edit/alignment";
import AlignmentDialog from "@/components/pages/edit/AlignmentDialog.vue";
import InputRecorder from "@/components/pages/edit/InputRecorder.vue";
import { createKey, createMouse, useEditLayout } from "@/composables/edit/useEditLayout";
import { useEditItemByKey } from "@/composables/edit/useEditItemByKey";
import { showErrorMessage } from "@/services/message";
import router from "@/router";
import { useViewport } from "@/composables/edit/useViewport";
import { workBackground } from "@/composables/edit/viewport";
import InputTest from "@/components/pages/edit/InputTest.vue";
import StudioBar from "@/components/pages/edit/StudioBar.vue";
import StudioLayout from "@/components/pages/edit/StudioLayout.vue";
import StudioIcon from "@/components/pages/edit/StudioIcon.vue";
import LayoutMenu from "@/components/pages/edit/LayoutMenu.vue";
import WorkspaceZoom from "@/components/pages/edit/WorkspaceZoom.vue";
import ImageLibrary from "@/components/pages/edit/ImageLibrary.vue";
import ImageTiles from "@/components/pages/edit/ImageTiles.vue";
import ItemThumbnail from "@/components/pages/edit/ItemThumbnail.vue";
import LayoutSample from "@/components/pages/edit/LayoutSample.vue";
import { useStudioImages } from "@/composables/edit/useStudioImages";
import { nanoid } from "nanoid/non-secure";
import type { ImageDimensions } from "@shared/keyAppearance";
import { createDecoration, decorationOrder, moveDecoration, trayImages, type DecorationDirection } from "@/composables/edit/decoration";
import { withImage } from "@/composables/edit/imageRequest";
import BackgroundTray from "@/components/pages/edit/BackgroundTray.vue";
import PartsTray from "@/components/pages/edit/PartsTray.vue";
import { useEditSelection } from "@/composables/edit/useEditSelection";
import { useStyleTrial } from "@/composables/edit/useStyleTrial";
import StyleShelf from "@/components/pages/edit/StyleShelf.vue";
import StyleRangeDialog from "@/components/pages/edit/StyleRangeDialog.vue";
import StyleTrialNotice from "@/components/pages/edit/StyleTrialNotice.vue";
import { useEditNotice } from "@/composables/edit/useEditNotice";
import { geometryOf, itemName, selectionBounds, snapOrigin, type Geometry } from "@/composables/edit/selection";
import StudioInspector from "@/components/pages/edit/StudioInspector.vue";
import SelectionActions from "@/components/pages/edit/SelectionActions.vue";
import EditorDialog from "@/components/pages/edit/EditorDialog.vue";
import restoreIcon from "@/assets/editor/restore.svg?url";
import { replaceKeyImage } from "@shared/keyAppearance";
import { getLayerItemLabel, type LayerSelectionRequest } from "@/utils/layerOrder";

const route = useRoute();
const store = useStore();
// 旧ホームからも飾りを全項目編集できる画面で開く。表示設定の既定値は変えない。
const modern = route.name === "Studio" || store.layouts.some(data =>
  data.id === route.params.layoutId && data.keys.some(item => item.type === "decoration"));
const menu = ref<"menu" | "settings" | "shortcuts">();
const panel = ref(false);
const testing = ref(false);
const testButton = ref<HTMLButtonElement>();
type TrayTab = "parts" | "styles" | "images" | "background";
const tray = ref<TrayTab>("parts");
const collapsed = ref(false);
const tabs = [
  { id: "parts", title: "パーツ", icon: "inactivePieces", active: "pieces" },
  { id: "styles", title: "スタイル", icon: "palette", active: "activePalette" },
  { id: "images", title: "画像", icon: "picture", active: "activePicture" },
  { id: "background", title: "背景", icon: "background", active: "activeBackground" }
] as const;

/** スタイルとレイアウトを取り違えた場合、試着と保存を解決した上でホームに移る。 */
const openLayoutImport = () => {
  void router.push({ name: "Index", query: { layoutId: store.activeLayout?.id, open: "layouts" } });
};

/** 保存が終わった編集対象をホームでも選択しておく。 */
const done = () => {
  menu.value = undefined;
  void router.push({ name: "Index", query: { layoutId: store.activeLayout?.id } });
};

const { showSave, cancelLeave, retrySave, awaitSave } = useEditorExit(() => {
  testing.value = false;
  return beforeTrialLeave();
});
watch(showSave, visible => { if (visible) testing.value = false; });
const { addKey, addMouse } = useEditLayout();
const { updateItemByKey, canPaste } = useEditItemByKey();
const asideTab = ref<"layers" | "settings">("settings");
const imageDetail = ref<KeyboardKeyImageState>();
const properties = ref<HTMLElement>();
const backButton = ref<HTMLButtonElement>();
let appearanceScroll = 0;
const imageSelectionTarget = ref<ImageSelectionTarget>();
const previewRef = ref<HTMLDivElement>();
const moveableRef = ref<Moveable>();
const showImageDialog = ref(false);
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

const isCanvasPanning = computed(() => Boolean(canvasPanState.value));

const layout = computed<LayoutData | undefined>(() =>
  store.$state.layouts.find((layout) => layout.id === route.params.layoutId),
);
const items = computed(() => (layout.value ? layout.value.keys : []));
const aligning = ref(false);
const recording = ref(false);
const recorded = ref<string[]>([]);
const highlighted = computed(() => getActiveKeyboardCodes(recorded.value, {
  capsLock: false, numLock: false, scrollLock: false
}));
const labelDraft = ref<KeyboardKeyData>();
const itemsCount = computed(() => (items.value ? items.value.length : 0));
const {
  selectedItemIds, selectedItems, activeKeyIndexes, detail, detailId, hiddenItemIds, select, selectIds
} = useEditSelection(items);
const imagesInTray = computed(() => trayImages(store.images));
const selectedDecoration = computed(() => selectedItems.value.length === 1 && detail.value?.type === "decoration"
  && !hiddenItemIds.value.includes(detail.value.id) ? detail.value : undefined);
const order = computed(() => selectedDecoration.value && decorationOrder(items.value, selectedDecoration.value));
const selectedItemsCount = computed(() => selectedItems.value.length);
/** 回転済みの外接矩形と中央線から、表示中の要素だけをガイドにする。 */
const guides = computed(() => {
  const data = layout.value;
  const vertical = new Set<number>();
  const horizontal = new Set<number>();
  if (modern && data && selectedItemIds.value.length) {
    vertical.add(0).add(data.width / 2).add(data.width);
    horizontal.add(0).add(data.height / 2).add(data.height);
    const skip = new Set([...selectedItemIds.value, ...hiddenItemIds.value]);
    for (const item of items.value) {
      if (skip.has(item.id)) continue;
      const rect = selectionBounds([item]);
      vertical.add(rect.x).add(rect.x + rect.width).add(rect.x + rect.width / 2);
      horizontal.add(rect.y).add(rect.y + rect.height).add(rect.y + rect.height / 2);
    }
  }
  return { x: [...vertical], y: [...horizontal] };
});

const dragGuide = ref<{ x?: number; y?: number }>({});
/** まだ Moveable の対象ではない最初の押下にも、同じスナップ距離を適用する。 */
const snapFirstDrag = (item: LayoutItemData, x: number, y: number) => {
  const rect = selectionBounds([{ ...item, x, y }]);
  const snapped = snapOrigin(rect, guides.value, 4 / zoom.value);
  dragGuide.value = snapped.lines;
  return { x: position(x + snapped.dx), y: position(y + snapped.dy) };
};

const itemIdSelectors = computed(() =>
  trial.value || recording.value ? [] : activeKeyIndexes.value
    .map((index) => items.value?.[index])
    .filter(
      (item): item is LayoutItemData =>
        Boolean(item) && !hiddenItemIds.value.includes(item?.id ?? ""),
    )
    .map((item) => `#layout-area .configurable#${CSS.escape(item.id)}`),
);

const { zoom, percent, surface, canvasStyle, placement: layoutPlacementStyle, resize, stepZoom, pointAt } =
  useViewport(previewRef, layout, modern, () => updateSelectionFrame());

const layoutStyle = computed(() => {
  return {
    width: `${layout.value?.width}px`,
    height: `${layout.value?.height}px`,
    ...(layout.value && workBackground(layout.value.background, surface.value)),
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
  if (modern) {
    resize();
    return;
  }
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
 * Clears the current item selection and refreshes Moveable frames.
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
  if (!(target instanceof Element)) return false;

  return Boolean(
    target.closest(
      ".configurable, [class*='moveable'], button, input, textarea, select, a, [contenteditable='true']",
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

  canvasPanState.value = null;
};

/**
 * Starts panning the large edit canvas from an empty canvas/background area.
 */
const onCanvasPointerDown = (event: PointerEvent) => {
  const preview = previewRef.value;
  if (!preview || event.button !== 0 || !event.isPrimary) return;
  if (recording.value) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (trial.value) {
    event.preventDefault();
    event.stopPropagation();
    void beforeTrialLeave();
    return;
  }
  const target = event.target instanceof Element ? event.target.closest<HTMLElement>(".configurable") : null;
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  if (target) {
    onItemPress(event, target);
    return;
  }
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

  if (!state.hasMoved) return;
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
    moveableRef.value?.updateSelectors();
    moveableRef.value?.updateRect();
  });
};

const actionsOpen = ref(false);
const { library, request, context: imageContext, button: sampleButton, open: openLibrary, choose: chooseAsset, close: closeLibrary } =
  useStudioImages(layout, detail);
const { notice, dismiss, notify, undoNotice } = useEditNotice(selectIds);
const rangeOpen = ref(false);
const hasKeys = computed(() => items.value.some(item => item.type === "key"));
let previousTray: { tab: TrayTab; collapsed: boolean };
const {
  scope: trial, ids: trialIds, label: trialLabel, candidate, pressed: showPressed, warning: trialWarning,
  valid: trialValid, trialItems, start: startTrial, range: setRange, finish: finishTrial,
  apply: applyTrial, beforeLeave: beforeTrialLeave, resolve: resolveTrial
} = useStyleTrial(layout, selectedItemIds, detail, hiddenItemIds, () => {
  rangeOpen.value = false;
  tray.value = previousTray.tab;
  collapsed.value = previousTray.collapsed;
  updateSelectionFrame();
}, notify);

/** 未確定の試着から直接テストする場合も、試着を解決してから出力する。 */
const beginTest = async () => {
  if (recording.value || labelDraft.value || showSave.value || !await beforeTrialLeave()) return;
  dismiss();
  testing.value = true;
};

/** 表示倍率やパンを作り直さず、元の操作ボタンにフォーカスを戻す。 */
const endTest = () => {
  testing.value = false;
  void nextTick(() => testButton.value?.focus({ preventScroll: true }));
};

/** 以前のトレイとプロパティを保持し、試着を離れる操作だけを確認する。 */
const showTab = async (tab: TrayTab) => {
  if (tab === "styles") {
    if (labelDraft.value) return notify("表示名の編集を完了してからスタイルを選んでください。", false);
    if (!startTrial()) return;
    dismiss();
    previousTray = { tab: tray.value, collapsed: collapsed.value };
  } else if (!await beforeTrialLeave()) return;
  tray.value = tab;
  collapsed.value = false;
};

/** メニューから別のレイアウトへ移動する前に試着を解決する。 */
const openMenu = async () => {
  if (await beforeTrialLeave()) menu.value = "menu";
};

/** 試着中だけは折り畳みで操作ボタンを失わないようにする。 */
const fold = async () => {
  const value = !collapsed.value;
  if (await beforeTrialLeave()) collapsed.value = value;
};

/** 対象がなければ、新規追加または一覧から選び直す。 */
const pickKey = () => {
  resolveTrial(false);
  if (!hasKeys.value) return showTab("parts");
  if (!panel.value) void togglePanel();
};

/** 選択した項目をトレイ側のボタンからも追加・解除・復元できるようにする。 */
const selectRange = (ids: string[]) => {
  actionsOpen.value = false;
  selectIds(ids);
  updateSelectionFrame();
};

/** レイヤー欄と作業面で同じ倍率とスクロールを使う。 */
const togglePanel = async () => {
  const open = !panel.value || !!trial.value;
  if (!await beforeTrialLeave()) return;
  panel.value = open;
  if (panel.value) collapsed.value = true;
  updateSelectionFrame();
};

/** キーボードとメニューで同じ操作を実行する。 */
const selectionCommand = (command: "duplicate" | "copy" | "paste" | "delete") => {
  actionsOpen.value = false;
  const previous = [...selectedItemIds.value];
  if (!previous.length && command !== "paste") return;
  /** 編集画面のクリップボードを共有し、対象がないときは何もしない。 */
  const apply = (key: string) => updateItemByKey({
    key, shiftKey: false, ctrlKey: key !== "Delete", metaKey: false,
  }, activeKeyIndexes);
  if (command === "copy" || command === "duplicate") apply("c");
  if (command === "copy") {
    notify(previous.length + "個をコピーしました", false);
    return;
  }
  if (command !== "delete" && !canPaste.value) return;
  const { shouldUpdateRect } = apply(command === "delete" ? "Delete" : "v");
  if (!shouldUpdateRect) {
    if (command !== "delete") notify("貼り付け先が座標の範囲外です。位置を変えてからコピーしてください。", false);
    return;
  }
  updateSelectionFrame();
  if (command === "delete") notify("選択した項目を削除しました", true, previous, true);
  else notify(command === "paste" ? "貼り付けました" : "複製しました", true, previous);
};

/** 復元時は現在も存在する ID の選択だけを維持する。 */
const restoreLayout = (redo: boolean) => {
  if (redo ? store.redo() : store.undo()) updateSelectionFrame();
};

/** 記録の確認を終えたら、点灯と選択枠を元に戻す。 */
const endRecording = () => {
  recording.value = false;
  recorded.value = [];
  updateSelectionFrame();
};

/** 入力を受け付ける場所を記録用のダイアログに限定する。 */
const startRecording = () => {
  if (labelDraft.value) return notify("表示名の編集を完了してから記録してください。", false);
  dismiss();
  recording.value = true;
  updateSelectionFrame();
};

/** 記録した1個もキーセットも、選択と履歴の単位を追加操作に合わせる。 */
const insertParts = (keys: LayoutItemData[], message: string) => {
  const previous = [...selectedItemIds.value];
  if (!layout.value || !store.addItems(layout.value.id, keys)) return;
  endRecording();
  selectRange(keys.map(key => key.id));
  notify(message, true, previous);
};

/** 初回追加は表示中央、ドロップ時は指定点をレイアウト座標として使用する。 */
const insertionPoint = (pointer?: PointerEvent) => {
  const bounds = previewRef.value?.getBoundingClientRect();
  const data = layout.value;
  if (!bounds || !data) return;
  if (pointer && (pointer.clientX < bounds.left || pointer.clientX >= bounds.right ||
    pointer.clientY < bounds.top || pointer.clientY >= bounds.bottom)) return;
  const center = pointAt(pointer?.clientX ?? bounds.x + bounds.width / 2, pointer?.clientY ?? bounds.y + bounds.height / 2);
  if (!center) return;
  // スクロール位置が整数に丸められたときも、中央クリックで端数を残さない。
  if (!pointer) {
    if (Math.abs(center.x - data.width / 2) * zoom.value < 1) center.x = data.width / 2;
    if (Math.abs(center.y - data.height / 2) * zoom.value < 1) center.y = data.height / 2;
  }
  return center;
};

/** 画像を明示的に置く操作だけを記録し、閲覧や取り込み自体は履歴に含めない。 */
const placeDecoration = (image: LayoutItemImage, size: ImageDimensions, pointer?: PointerEvent) => {
  const data = layout.value;
  if (!data || testing.value || trial.value || recording.value || request.value) return;
  const center = insertionPoint(pointer);
  if (!center || !store.images.some(row => row.id === image.id)) return;
  if (pointer && (center.x < 0 || center.y < 0 || center.x > data.width || center.y > data.height)) {
    notify("配信範囲の中で画像を離してください。", false);
    return;
  }
  const art = createDecoration(data, image, size, center, "decoration-" + nanoid());
  if (!pointer) void closeLibrary();
  insertParts([art], "飾りを追加しました");
};

/** 個別編集中の飾り1件だけを移す。前後のレイヤーや選択を維持する。 */
const changeDepth = (direction: DecorationDirection) => {
  const data = layout.value;
  const item = detail.value;
  if (!data || item?.type !== "decoration" || hiddenItemIds.value.includes(item.id)) return;
  if (!store.reorderItems(data.id, moveDecoration(data.keys, item, direction))) return;
  const label = decorationOrder(data.keys, item).label;
  notify(label + "に移動しました", true, selectedItemIds.value);
  updateSelectionFrame();
};

/** 画面内の配信領域に空きがあるときだけ既存キーの隣に置く。 */
const additions = (keys: KeyboardKeyData[], center: { x: number; y: number }, drop = false) => {
  const styled = keys.map(key => matchingCap(key, items.value).key);
  const area = previewRef.value;
  const data = layout.value;
  if (drop || !area || !data) return styled;
  const dx = area.clientWidth / zoom.value / 2;
  const dy = area.clientHeight / zoom.value / 2;
  const x = Math.max(0, center.x - dx);
  const y = Math.max(0, center.y - dy);
  return placeBeside(styled, items.value, {
    x, y, width: Math.min(data.width, center.x + dx) - x, height: Math.min(data.height, center.y + dy) - y
  });
};

/** 配置済みの同じ入力とは別に、新しい ID で追加する。 */
const placePart = (type: Part, pointer?: PointerEvent) => {
  const center = insertionPoint(pointer);
  if (!center) return;
  if (type === "key" || type === "mouse") {
    const point = { x: position(center.x - 24) + 24, y: position(center.y - 24) + 24 };
    insertParts([type === "key" ? createKey(point) : createMouse(point)], partNames[type] + "を追加しました");
    return;
  }
  const keys = createKeySet(type, center, () => createKey(center));
  insertParts(additions(keys, center, !!pointer), (type === "space" ? "Space" : partNames[type] + " の4個") + "を追加しました");
};

/** 記録の確定まで名前や入力を保存しない。 */
const addRecorded = (binding: Binding, label: string) => {
  const center = insertionPoint();
  if (!center || !recording.value || !label.trim() || !binding.codeMap.length) return;
  insertParts(additions([namedKey(createKey(center), center, binding, label)], center), "「" + label + "」を追加しました");
};

/** 確定時の選択で再計算し、プレビューや同じ位置への適用は履歴に積まない。 */
const applyAlignment = (axis: Direction, anchor: Anchor, gap: number) => {
  if (!layout.value || layout.value.id !== store.activeLayout?.id) return;
  const positions = arrange(alignmentLine(selectedItems.value, axis), axis, anchor, gap);
  if (!positions) return;
  aligning.value = false;
  const targets = new Map(selectedItems.value.map(item => [item.id, item]));
  if (!positions.some(entry => targets.get(entry.id)?.[axis] !== entry.value)) return;
  for (const entry of positions) targets.get(entry.id)![axis] = entry.value;
  if (store.commitEdits(layout.value.id)) notify(positions.length + "個を整列しました", true, selectedItemIds.value);
  updateSelectionFrame();
};

const isItemHidden = (itemId: string): boolean =>
  hiddenItemIds.value.includes(itemId);

/** 一覧とキャンバスで同じ ID 集合を操作する。 */
const onSelectLayerItem = (request: LayerSelectionRequest): void => {
  select(request);
  updateSelectionFrame();
};

const onToggleLayerVisibility = (itemId: string): void => {
  hiddenItemIds.value = hiddenItemIds.value.includes(itemId)
    ? hiddenItemIds.value.filter((id) => id !== itemId)
    : [...hiddenItemIds.value, itemId];
  updateSelectionFrame();
};

/** 選択順とは独立した描画順だけを保存する。 */
const onReorderLayers = (orderedItemIds: string[]): void => {
  if (!layout.value || !store.reorderItems(layout.value.id, orderedItemIds)) return;
  if (modern) notify("レイヤーの順序を変更しました", true, selectedItemIds.value);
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

/** 選択枠が未生成のときも最初の押下から移動量を追跡する。 */
const onItemPress = (event: PointerEvent, target: HTMLElement): void => {
  const additive = event.shiftKey || event.metaKey || event.ctrlKey;
  const selected = selectedItemIds.value.includes(target.id);
  asideTab.value = "settings";
  if (selected && !additive) return;
  event.preventDefault();
  event.stopPropagation();
  onSelectLayerItem({ itemId: target.id, additive, range: false });
  const item = items.value.find((entry) => entry.id === target.id);
  if (additive || !item) return;

  const { x, y } = item;
  const listeners = new AbortController();
  firstPress = listeners;
  const options = { signal: listeners.signal };
  /** 基準点はドラッグ開始時に固定し、短い操作でも終点を反映する。 */
  const move = (pointer: PointerEvent): void => {
    if (pointer.pointerId !== event.pointerId) return;
    const dx = pointer.clientX - event.clientX;
    const dy = pointer.clientY - event.clientY;
    if (!geometryChanged && Math.hypot(dx, dy) < panThreshold) return;
    previewTransform(target, snapFirstDrag(item, x + dx / zoom.value, y + dy / zoom.value));
    updateSelectionFrame();
  };
  /** ポインターを放した時点で1回だけ保存する。 */
  const end = (pointer: PointerEvent): void => {
    if (pointer.pointerId !== event.pointerId) return;
    listeners.abort();
    firstPress = undefined;
    if (pointer.type === "pointerup") {
      move(pointer);
      finishTransform();
    } else cancelTransform();
  };
  target.setPointerCapture(event.pointerId);
  target.addEventListener("pointermove", move, options);
  target.addEventListener("pointerup", end, options);
  target.addEventListener("lostpointercapture", end, options);
  target.addEventListener("pointercancel", end, options);
};

/** 複数選択枠をクリックした場合だけ、直下の要素に選択を絞る。 */
const onClickGroup = (event: OnClickGroup): void => {
  const target = event.inputTarget?.closest(".configurable");
  if (!target) return;
  const { shiftKey, metaKey, ctrlKey } = event.inputEvent;
  onSelectLayerItem({ itemId: target.id, additive: shiftKey || ctrlKey || metaKey, range: false });
  asideTab.value = "settings";
};

const startingGeometry = new Map<string, Geometry>();
let firstPress: AbortController | undefined;
let geometryChanged = false;

/** 途中のプレビューだけを破棄し、ドラッグより前の履歴を残す。 */
const cancelTransform = (): void => {
  firstPress?.abort();
  firstPress = undefined;
  dragGuide.value = {};
  if (!geometryChanged) return;
  geometryChanged = false;
  for (const item of items.value) {
    const before = startingGeometry.get(item.id);
    if (before) Object.assign(item, before);
  }
  startingGeometry.clear();
  moveableRef.value?.stopDrag();
  updateSelectionFrame();
};

/** 操作中は表示だけを更新する。クリックのみの場合は履歴を作らない。 */
const previewTransform = (target: Element, patch: Partial<Geometry>): void => {
  if (!isConnectedTarget(target)) return;
  const item = items.value.find((entry) => entry.id === target.id);
  if (!item) return;
  for (const key of Object.keys(patch) as (keyof Geometry)[]) {
    const value = patch[key];
    if (value !== undefined && Number.isFinite(value) && item[key] !== value) {
      if (!startingGeometry.has(item.id)) startingGeometry.set(item.id, geometryOf(item));
      item[key] = value;
      geometryChanged = true;
    }
  }
};

/** 単体でも複数でも操作終了時に1回だけ保存する。 */
const finishTransform = (): void => {
  dragGuide.value = {};
  startingGeometry.clear();
  if (!geometryChanged || !layout.value) return;
  geometryChanged = false;
  void store.commitEdits(layout.value.id);
  updateSelectionFrame();
};

/** 移動と変形に伴う原点移動を同一の座標系で扱う。 */
const dragPosition = (drag: OnDrag) => ({ x: position(drag.left), y: position(drag.top) });

/** 要素の位置を更新する。 */
const onDrag = (event: OnDrag): void => previewTransform(event.target, dragPosition(event));

/** 選択中の全要素を移動する。 */
const onDragGroup = (event: OnDragGroup): void => event.events.forEach(onDrag);

/** 保存可能な寸法内で反対側のハンドルを固定する。 */
const limitResize = (event: OnResizeStart): void => {
  event.setMin([1, 1]);
  event.setMax([coordinateLimit, coordinateLimit]);
};

/** 子要素ごとにサイズの制限を適用する。 */
const limitGroupResize = (event: OnResizeGroupStart): void => event.events.forEach(limitResize);

/** 左端・上端・回転後のリサイズに伴う位置補正も反映する。 */
const onResize = (event: OnResize): void => {
  const initial = startingGeometry.get(event.target.id) ?? items.value.find(item => item.id === event.target.id);
  if (initial) previewTransform(event.target, resizeFromHandle(initial, event.direction, event.width, event.height));
};

/** グループの固定点は個別の角とは異なるため、選択枠基準の位置と寸法を反映する。 */
const onResizeGroup = (event: OnResizeGroup): void => {
  for (const child of event.events) {
    previewTransform(child.target, {
      ...dragPosition(child.drag),
      width: Math.max(1, position(child.width)),
      height: Math.max(1, position(child.height)),
    });
  }
};

/** 回転の向きを保持しながら角度を正規化する。 */
const onRotate = (event: OnRotate): void => {
  previewTransform(event.target, { rotation: wrapRotation(event.rotation) });
};

/** 各要素を選択枠全体の中心のまわりで回転する。 */
const onRotateGroup = (event: OnRotateGroup): void => {
  for (const child of event.events) {
    previewTransform(child.target, { ...dragPosition(child.drag), rotation: wrapRotation(child.rotation) });
  }
};

/** ラベルをドラッグしている間も選択枠を追従させる。 */
const previewItem = (data: LayoutItemData): void => {
  const item = items.value.find((entry) => entry.id === data.id);
  if (!item) return;
  Object.assign(item, data);
  updateSelectionFrame();
};

/** キャンバスの寸法も確定前は保存しない。 */
const previewLayout = (patch: Partial<Pick<LayoutData, "width" | "height">>): void => {
  if (layout.value) Object.assign(layout.value, patch);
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
  const id = layout.value.id;
  const layoutName = layout.value.name?.trim() || "このレイアウト";
  const confirmed = window.confirm(`「${layoutName}」を削除しますか？`);
  if (!confirmed) return;
  if (!(await awaitSave())) return;
  if (await store.deleteLayout(id)) await router.replace({ name: "Index" });
};

/** 編集で扱うキーだけを引き受け、ウィンドウの終了や Tab 移動を妨げない。 */
const onKeyDown = (e: KeyboardEvent) => {
  // Esc でダイアログが先に消えても、キーが発生した時点の経路で判定する。
  if (e.defaultPrevented || e.isComposing || testing.value || recording.value || aligning.value ||
    labelDraft.value || showSave.value || showImageDialog.value || library.value || menu.value || actionsOpen.value ||
    e.composedPath().some(node => node instanceof Element && node.matches(".el-overlay, [role='dialog'], [role='alertdialog'], .el-popper")) ||
    document.querySelector(".editor-dialog, .el-popper:not([aria-hidden='true']) [role='listbox']")) return;
  if (trial.value) {
    if (e.key === "Escape") finishTrial();
    return;
  }
  if (isShortcutControlTarget(e.target) && !(modern && e.target instanceof HTMLElement &&
    e.target.closest("button") && !e.target.closest(".el-input, .el-popper"))) return;
  if (e.key === "Escape") {
    if (geometryChanged || firstPress) cancelTransform();
    else clearSelection();
    return;
  }
  if (geometryChanged || firstPress) return;

  if (e.altKey) return;
  const shortcut = e.metaKey || e.ctrlKey;
  if (shortcut
    ? !["c", "v", "z"].includes(e.key.toLowerCase())
    : !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Backspace", "Delete"].includes(e.key)) return;
  e.preventDefault();
  if (modern) {
    if (e.key === "Delete" || e.key === "Backspace") return selectionCommand("delete");
    if (shortcut && !e.shiftKey && e.key.toLowerCase() === "c") return selectionCommand("copy");
    if (shortcut && !e.shiftKey && e.key.toLowerCase() === "v") return selectionCommand("paste");
  }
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
        if (keyItem.images[type] === imageId) {
          showImageDialog.value = false;
          return;
        }
        if (keyItem.appearance?.nineSlice?.[type] &&
          !window.confirm("この画像の四辺の値をリセットして変更しますか？ もう一方の画像の設定は変わりません。")) return;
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

watch([itemsCount, selectedItemIds, () => store.revision], updateSelectionFrame);

watch(
  () => layout.value?.id,
  () => {
    hiddenItemIds.value = [];
  },
);

onMounted(async () => {
  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("blur", cancelTransform);
  window.addEventListener("pointercancel", cancelTransform, true);

  if (!store.beginEdit(String(route.params.layoutId))) {
    await router.replace({ name: "Index" });
    return;
  }

  await nextTick();
  centerPreview();
});

onUnmounted(() => {
  document.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("blur", cancelTransform);
  window.removeEventListener("pointercancel", cancelTransform, true);
  firstPress?.abort();
  stopCanvasPan();
});
</script>

<template>
  <component :is="modern ? StudioLayout : ConfigLayout" :panel="panel" :shelved="!!trial || recording" :inert="testing">
    <template #header>
      <StudioBar v-if="modern" :name="layout?.name" :editable="!recording" @menu="openMenu">
        <button v-if="store.saveStatus === 'failed'" class="studio-button failure" @click="showSave = true">未保存・再試行</button>
        <button class="studio-button compact" title="元に戻す" aria-label="元に戻す" :disabled="recording || !!trial || !store.canUndo"
          @click="restoreLayout(false)"><StudioIcon name="undo" /></button>
        <button class="studio-button compact" title="やり直す" aria-label="やり直す" :disabled="recording || !!trial || !store.canRedo"
          @click="restoreLayout(true)"><StudioIcon name="redo" /></button>
        <span class="bar-divider" />
        <button class="studio-button" :disabled="recording" :aria-pressed="panel && !trial && !recording" @click="togglePanel">
          <StudioIcon :name="panel ? 'selectedLayers' : 'layers'" />レイヤー
        </button>
        <button ref="testButton" class="studio-button framed input-test" :disabled="recording || !!labelDraft" @click="beginTest">
          <StudioIcon name="inputTest" />入力テスト
        </button>
        <button class="studio-button primary done" :disabled="recording" @click="done">完了</button>
      </StudioBar>
      <Header v-else>
        <ElButton v-if="store.saveStatus === 'failed'" text type="danger" style="-webkit-app-region: no-drag"
          @click="showSave = true">未保存・再試行</ElButton>
      </Header>
    </template>
    <template #main>
      <main class="edit-main">
        <div class="canvas-status" v-if="!modern && layout">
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
            <span v-if="modern" class="dimensions" :style="{ left: layoutPlacementStyle.left, top: 'calc(' + layoutPlacementStyle.top + ' - 32px)' }">
              {{ layoutSizeLabel }}
            </span>
            <div
              id="layout-area"
              data-testid="layout-edit-area"
              class="container"
              :class="{ reduced: modern && zoom < 1 }"
              :style="[layoutStyle, layoutPlacementStyle]"
            >
              <template v-for="item in trialItems ?? items" :key="item.id">
                <KeyboardButton
                  v-if="item.type === 'key'"
                  v-show="!isItemHidden(item.id)"
                  class="configurable"
                  :id="item.id"
                  :class="{ trying: trial && trialIds.includes(item.id) }"
                  :is-down="recording ? isKeyboardKeyActive(item.codeMap, highlighted, item.activationMode)
                    : !!trialItems && showPressed && trialIds.includes(item.id)"
                  :key-data="labelDraft?.id === item.id ? labelDraft : item"
                />
                <DecorationImage
                  v-else-if="item.type === 'decoration'"
                  v-show="!isItemHidden(item.id)"
                  class="configurable"
                  :id="item.id"
                  :item="item"
                />
                <Mouse
                  v-else
                  v-show="!isItemHidden(item.id)"
                  class="configurable"
                  :id="item.id"
                  :data="item"
                />
              </template>
              <i v-if="dragGuide.x !== undefined" class="guide vertical" :style="{ left: dragGuide.x + 'px' }" />
              <i v-if="dragGuide.y !== undefined" class="guide horizontal" :style="{ top: dragGuide.y + 'px' }" />
              <Moveable
                ref="moveableRef"
                :target="itemIdSelectors"
                :draggable="true"
                :resizable="true"
                :check-resizable-error="false"
                :throttle-resize="1"
                :rotatable="true"
                :roundable="false"
                :snappable="true"
                :zoom="Math.min(4, 1 / zoom)"
                :vertical-guidelines="guides.x" :horizontal-guidelines="guides.y"
                :snap-threshold="4 / zoom"
                :snap-directions="{ top: true, bottom: true, left: true, right: true, center: true, middle: true }"
                :origin="false"
                :stop-propagation="true"
                :throttle-rotate="1"
                :throttle-drag="1"
                @click-group="onClickGroup"
                @drag="onDrag"
                @drag-group="onDragGroup"
                @drag-end="finishTransform"
                @drag-group-end="finishTransform"
                @resize-start="limitResize"
                @resize-group-start="limitGroupResize"
                @resize="onResize"
                @resize-group="onResizeGroup"
                @resize-end="finishTransform"
                @resize-group-end="finishTransform"
                @rotate="onRotate"
                @rotate-group="onRotateGroup"
                @rotate-end="finishTransform"
                @rotate-group-end="finishTransform"
              />
            </div>
          </div>
        </div>
        <div v-if="modern && !recording && layout && !items.length && tray === 'parts'" class="intro">
          <b>最初のキーを置きましょう</b>
          <span>下のパーツから選ぶか、キャンバスにドラッグしてください。</span>
          <button class="studio-button framed" @click="placePart('key')">キーを置く</button>
        </div>
        <div v-if="modern && !recording && !trial && layout?.keys.length" class="selection-tools">
          <button v-if="!selectedItemsCount" class="studio-button" @click="actionsOpen = true">
            <StudioIcon name="multiple" />複数選択
          </button>
          <template v-else>
            <template v-if="selectedDecoration && !panel">
              <button class="studio-button" @click="openLibrary('decoration')">画像を変更</button>
              <button v-if="order?.back" class="studio-button" @click="changeDepth('back')"><StudioIcon name="layers" />背面へ</button>
              <button v-else-if="order?.front" class="studio-button" @click="changeDepth('front')"><StudioIcon name="layers" />前面へ</button>
            </template>
            <strong v-else>{{ selectedItemsCount > 1 ? selectedItemsCount + '個選択中' : itemName(selectedItems[0]) }}</strong>
            <button v-if="!panel" class="studio-button" @click="togglePanel">プロパティ</button>
            <button v-if="selectedItemsCount > 1" class="studio-button compact" title="整列と間隔" aria-label="整列と間隔" @click="aligning = true">
              <StudioIcon name="barAlign" />
            </button>
            <button v-if="!panel && selectedItemsCount > 1" class="studio-button" @click="selectionCommand('duplicate')">複製</button>
            <button class="studio-button compact" aria-label="選択した項目" title="選択した項目" @click="actionsOpen = true"><StudioIcon name="more" /></button>
            <button class="studio-button compact" aria-label="選択を解除" title="選択を解除" @click="clearSelection"><StudioIcon name="close" /></button>
          </template>
        </div>
        <div v-if="modern && !recording && !trial && notice && !notice.removed" class="edit-notice" role="status">
          <span>{{ notice.text }}</span>
          <button v-if="notice.revision !== undefined" class="studio-button" @click="undoNotice">取り消す</button>
          <button class="studio-button compact" aria-label="通知を閉じる" @click="dismiss"><StudioIcon name="close" /></button>
        </div>
        <WorkspaceZoom v-if="modern" :percent="percent" @step="stepZoom" @resize="resize" />
      </main>
      <FloatActions v-if="!modern" class="editor-tools">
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
    <template #panel>
      <StudioInspector v-if="layout" :layout="layout" :selected="selectedItems" :hidden="hiddenItemIds" :detail="detail"
        @close="togglePanel" @align="aligning = true" @actions="actionsOpen = true" @settings="menu = 'settings'"
        @select="onSelectLayerItem" @range="selectRange" @detail="detailId = $event"
        @toggle="onToggleLayerVisibility" @reorder="onReorderLayers" @move-decoration="changeDepth" @refresh="updateSelectionFrame"
        @image="openLibrary" @label="labelDraft = $event" @message="notify($event, true, selectedItemIds)"
        @background="showTab('background')" @styles="showTab('styles')" />
    </template>
    <template #tray>
      <div v-if="recording" class="record-tray">
        <InputRecorder adding :items="items" :index="0" :binding="{ codeMap: [] }" @preview="recorded = $event"
          @create="addRecorded" @manual="placePart('key')" @cancel="endRecording" />
      </div>
      <div v-else class="tray-tabs" :class="{ styling: trial }">
        <button v-for="tab in tabs" :key="tab.id" class="studio-button tab"
          :aria-pressed="!collapsed && tray === tab.id" @click="showTab(tab.id)">
          <StudioIcon :name="!collapsed && tray === tab.id ? tab.active : tab.icon" />{{ tab.title }}
        </button>
        <template v-if="trial">
          <span v-if="!trialValid" role="alert" class="studio-error">対象が変わりました。選び直してください。</span>
          <span v-else class="trial-state" role="status"><StudioIcon name="trying" />{{ candidate ? "試着中" : "試着" }}</span>
          <button class="studio-button framed scope" aria-label="適用するキー" @click="rangeOpen = true">
            <span>{{ trialLabel }}</span><StudioIcon name="down" />
          </button>
          <button class="studio-button framed" @click="finishTrial">取消</button>
          <button class="studio-button primary" :disabled="!trialValid || !candidate" @click="applyTrial">{{ trialIds.length }}個に適用</button>
        </template>
        <button v-if="!trial && !collapsed && tray === 'images'" class="studio-button framed import-images" @click="openLibrary()">
          <StudioIcon name="plus" />取り込む
        </button>
        <button class="studio-button compact collapse" :aria-label="collapsed ? 'トレイを開く' : 'トレイを閉じる'"
          :aria-expanded="!collapsed" @click="fold"><StudioIcon name="collapse" /></button>
      </div>
      <div v-if="!recording && layout && !collapsed" class="tray-body">
        <StyleShelf v-if="trial" :current="candidate" :pressed="showPressed" @try="candidate = $event" @layouts="openLayoutImport" @press="showPressed = $event" />
        <div v-if="tray === 'images'" class="image-tray">
          <ImageTiles v-if="store.images.length" tray :images="imagesInTray" :active="selectedDecoration?.image"
            @choose="openLibrary(undefined, $event)" @place="placeDecoration" />
          <small v-else>ライブラリに画像がありません。</small>
        </div>
        <PartsTray v-if="tray === 'parts'" @place="placePart" @record="startRecording" />
        <BackgroundTray v-if="tray === 'background'" v-model:surface="surface" :layout="layout"
          @choose-image="openLibrary('background')" />
      </div>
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
            :detail="imageDetail" @open-detail="setImageDetail" @preview="previewItem" @change="onChangeInput" @open-image-dialog="openImageDialog" />
          <MouseConfig v-else-if="selectedMouseHead" :key="selectedMouseHead.id" :mouse-data="selectedMouseHead"
            @preview="previewItem" @change="onChangeInput" @open-image-dialog="openImageDialog" />
          <LayoutConfig v-else-if="layout" :layout="layout" @preview="previewLayout" @change="onChangeLayout"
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
  </component>
  <InputTest v-if="testing && layout" :layout="layout" from-editor @close="endTest" @done="testing = false; done()" />
  <ImageLibrary v-if="library && layout" :context="imageContext" :original="request?.original" :reset="request?.reset"
    :browse="!request" :initial="library.input" :upload="library.upload" @close="closeLibrary" @choose="chooseAsset" @place="placeDecoration">
    <template v-if="request" #default="{ id }">
      <LayoutSample v-if="request.slot === 'background'" class="image-preview" :layout="{ ...layout, background: { ...layout.background, image: id } }" />
      <ItemThumbnail v-else-if="detail" :item="withImage(detail, request.slot, id)" :size="148"
        :pressed="request.slot === 'keyActive'" :button="sampleButton" />
    </template>
  </ImageLibrary>
  <StyleRangeDialog v-if="rangeOpen && trial" :targets="trial" :name="detail && itemName(detail)" @cancel="rangeOpen = false"
    @change="setRange($event); rangeOpen = false" />
  <StyleTrialNotice v-if="trialWarning" :warning="trialWarning" :has-keys="hasKeys" :count="trialIds.length" :valid="trialValid"
    @cancel="resolveTrial(false)" @select="pickKey" @discard="finishTrial" @apply="applyTrial" />
  <AlignmentDialog v-if="aligning && layout" :layout="layout" :selected="selectedItems" @apply="applyAlignment" @cancel="aligning = false" />
  <SelectionActions v-if="actionsOpen" @align="actionsOpen = false; aligning = true" :items="items" :count="selectedItemsCount" :can-paste="canPaste"
    @close="actionsOpen = false" @command="selectionCommand" @range="selectRange" />
  <EditorDialog v-if="notice?.removed" :title="notice.text" :icon="restoreIcon" @cancel="dismiss">
    <div class="studio-group">
      <strong>{{ notice.ids?.length }}個を削除しました</strong>
      <div class="studio-info">レイアウトと、ライブラリの画像は残っています。<br />直前の操作は「元に戻す」で取り消せます。</div>
    </div>
    <template #footer>
      <ElButton @click="undoNotice"><StudioIcon name="noticeUndo" />元に戻す</ElButton>
      <ElButton type="primary" @click="dismiss">編集を続ける</ElButton>
    </template>
  </EditorDialog>
  <LayoutMenu v-if="menu && layout" :layout="layout" :start="menu" :await-save="awaitSave"
    @close="menu = undefined" @background="showTab('background')" @home="done" @save="menu = undefined; showSave = true" />
  <SaveDialog v-if="showSave" :name="layout?.name" :advice="store.saveAdvice" :failed="store.saveStatus === 'failed'"
    @cancel="cancelLeave" @retry="retrySave" />
</template>

<style scoped lang="scss">
.guide { position: absolute; display: block; pointer-events: none; background: var(--accent); z-index: 5; }
.guide.vertical { top: 0; height: 100%; width: 1px; }
.guide.horizontal { left: 0; width: 100%; height: 1px; }
.record-tray { height: 204px; }
.selection-tools, .edit-notice {
  position: absolute; display: flex; align-items: center; z-index: 2; background: white;
  box-shadow: 0 2px 12px #19316d12, 0 0 0 1px var(--line); border-radius: 8px;
  button { color: var(--accent); font-size: 14px; }
}
.selection-tools {
  bottom: 20px; left: 20px; max-width: calc(100% - 248px);
  strong { margin-left: 16px; padding-right: 8px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
}
.edit-notice {
  top: 12px; left: 50%; transform: translateX(-50%); z-index: 4;
  font-size: 14px; padding-left: 16px; white-space: nowrap; max-width: calc(100% - 32px);
  span { overflow: hidden; text-overflow: ellipsis; }
}
.studio .edit-main {
  --kmsk-accent: #2856d5;
  .preview {
    background: #f4f7fb url("@/assets/editor/dots.png") repeat;
    background-size: 20px 20px;
    scrollbar-width: none;
    isolation: isolate;
    cursor: grab;
    &.is-panning { cursor: grabbing; }
  }
  .editor-canvas { background-color: transparent; }
  .container {
    border-radius: 10px;
    box-shadow: 0 0 0 1px #b9cbe5, 0 6px 16px #162c5010;
  }
  .dimensions {
    position: absolute;
    color: var(--muted);
    font-size: 14px;
    line-height: 20px;
    white-space: nowrap;
    pointer-events: none;
  }
}
.bar-divider { width: 1px; height: 24px; background: var(--line); margin: 0 4px; }
@media (max-width: 1080px) {
  .studio .studio-button.input-test { padding: 0 8px; }
  .studio .bar-divider { margin: 0; }
}
.studio-button.done { min-width: 72px; }
.studio-button.failure { color: var(--danger); font-size: 13px; padding: 0 8px; }
.intro {
  position: absolute; inset: 40px 24px 72px; display: grid; gap: 12px;
  justify-items: center; align-content: center; color: var(--muted); pointer-events: none;
  button { pointer-events: auto; }
  b { color: var(--ink); font-size: 20px; }
}
.tray-tabs {
  display: flex; align-items: center; gap: 12px; padding: 0 20px; height: 52px; border-bottom: 1px solid var(--line);
  overflow-x: auto;
  .studio-button.tab {
    position: relative;
    height: 100%;
    font-size: 16px;
    padding: 0 16px;
    color: var(--muted);
    &[aria-pressed=true] {
      background: transparent; color: var(--accent);
      &::after { content: ""; position: absolute; height: 2px; inset: auto 4px -1px; background: var(--accent); }
    }
  }
  &.styling {
    gap: 8px;
    .trial-state, .studio-error { margin-left: auto; }
    .trial-state { display: flex; flex: none; align-items: center; gap: 8px; height: 32px; padding: 0 16px; border-radius: 8px;
      background: var(--soft); color: var(--accent); font-weight: 700; }
    .scope span { max-width: 144px; overflow: hidden; text-overflow: ellipsis; }
    .collapse { margin-left: 0; }
    @media (max-width: 1120px) {
      gap: 4px; padding-inline: 12px;
      .studio-button:not(.compact), .trial-state { padding-inline: 12px; font-size: 14px; }
      .scope span { max-width: 112px; }
    }
  }
  .import-images { margin-left: auto; }
  .import-images + .collapse { margin-left: 0; }
  @media (max-width: 1120px) {
    &:has(.import-images) { padding-inline: 12px; gap: 4px; }
    &:has(.import-images) .studio-button:not(.compact) { font-size: 14px; padding-inline: 8px; }
  }
  .collapse { margin-left: auto; &[aria-expanded=false] img { transform: rotate(180deg); } }
}
/* キャンバス単位で合成してから縮小し、四辺の継ぎ目に下地が透けるのを防ぐ。 */
.container.reduced:has(:deep(.is-sliced)) { will-change: transform; }
.configurable.trying { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 14px; }
.image-tray { display: flex; align-items: center; gap: 8px; min-height: 120px; }
.image-tray small { color: var(--muted); }
.image-preview { width: 100%; height: 100%; }
.tray-body { min-width: 0; }
.edit-main {
  isolation: isolate;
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
  user-select: none;
  &:active { cursor: grabbing; }
  :deep(img) { -webkit-user-drag: none; }
}
.container :deep(.moveable-control-box) {
  --moveable-color: var(--kmsk-accent);
  .moveable-control {
    background: #f3f4f5;
    border: 1px solid var(--moveable-color);
    box-sizing: border-box;
    &.moveable-direction {
      width: 8px;
      height: 8px;
      margin: -4px;
      border-radius: 0;
      &::after { content: ""; position: absolute; inset: -3px; }
    }
  }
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
