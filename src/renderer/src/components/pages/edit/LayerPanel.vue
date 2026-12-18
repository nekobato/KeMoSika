<script setup lang="ts">
import type { LayoutItemData } from "@shared/types";
import { Icon } from "@iconify/vue";
import { computed, ref, watch } from "vue";
import { usePointerDrag } from "@/composables/edit/usePointerDrag";
import { layerHints, itemName } from "@/composables/edit/selection";
import ItemThumbnail from "./ItemThumbnail.vue";
import StudioIcon from "./StudioIcon.vue";
import {
  getLayerItemLabel,
  getLayerItems,
  moveLayerItems,
  type LayerDropPosition,
  type LayerSelectionRequest,
} from "@/utils/layerOrder";

const { items, selectedItemIds, hiddenItemIds, modern } = defineProps<{
  modern?: boolean;
  items: LayoutItemData[];
  selectedItemIds: string[];
  hiddenItemIds: string[];
}>();

const emit = defineEmits<{
  reorder: [orderedItemIds: string[]];
  select: [request: LayerSelectionRequest];
  toggleVisibility: [itemId: string];
}>();

const drag = usePointerDrag();
const hints = computed(() => layerHints(items));
const list = ref<HTMLElement>();

/** キャンバスで選んだ行を一覧内に表示し、詳細のスクロール位置は保持する。 */
watch([() => selectedItemIds, list], ([ids, element], previous) => {
  const target = ids.find(id => !previous?.[0]?.includes(id)) ?? ids[0];
  if (!modern || !element || !target) return;
  const row = Array.from(element.querySelectorAll<HTMLElement>("[data-item-id]"))
    .find(node => node.dataset.itemId === target);
  row?.scrollIntoView({ block: "nearest" });
}, { flush: "post" });

const draggingItemIds = ref<string[]>([]);
const dropTargetId = ref<string>();
const dropPosition = ref<LayerDropPosition>();

const layerItems = computed(() => getLayerItems(items));
const selectedItemIdSet = computed(() => new Set(selectedItemIds));
const hiddenItemIdSet = computed(() => new Set(hiddenItemIds));
const draggingItemIdSet = computed(() => new Set(draggingItemIds.value));

const clearDragState = (): void => {
  draggingItemIds.value = [];
  dropTargetId.value = undefined;
  dropPosition.value = undefined;
};

const onSelect = (itemId: string, event: MouseEvent): void => {
  emit("select", {
    itemId,
    additive: event.metaKey || event.ctrlKey,
    range: event.shiftKey,
  });
};

/** 未選択行はその行だけを、選択済みの行はまとめて移す。 */
const beginDrag = (itemId: string) => {
  const isSelected = selectedItemIdSet.value.has(itemId);
  draggingItemIds.value = isSelected ? [...selectedItemIds] : [itemId];

  if (!isSelected) {
    emit("select", { itemId, additive: false, range: false });
  }
};

/** 従来のレイヤー一覧からのドラッグ。 */
const onDragStart = (event: DragEvent, itemId: string): void => {
  if (modern) return;
  beginDrag(itemId);
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", itemId);
  }
};

const onDragOver = (event: DragEvent, itemId: string): void => {
  if (
    draggingItemIds.value.length === 0 ||
    draggingItemIdSet.value.has(itemId)
  ) {
    dropTargetId.value = undefined;
    return;
  }

  const target = event.currentTarget;
  if (!(target instanceof HTMLElement)) return;

  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";

  const bounds = target.getBoundingClientRect();
  dropTargetId.value = itemId;
  dropPosition.value =
    event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
};

const onDrop = (event: DragEvent, itemId: string): void => {
  if (
    draggingItemIds.value.length === 0 ||
    draggingItemIdSet.value.has(itemId) ||
    dropTargetId.value !== itemId ||
    !dropPosition.value
  ) {
    clearDragState();
    return;
  }

  event.preventDefault();
  commitDrop(itemId);
};

/** 有効な挿入線を確定する。 */
const commitDrop = (itemId: string) => {
  if (!dropPosition.value) return;
  const reorderedItems = moveLayerItems(
    items,
    draggingItemIds.value,
    itemId,
    dropPosition.value,
  );
  const didOrderChange = reorderedItems.some(
    (item, index) => item.id !== items[index]?.id,
  );

  if (didOrderChange) {
    emit(
      "reorder",
      reorderedItems.map((item) => item.id),
    );
  }

  clearDragState();
};
/** 反転した表示順の行をヒットテストする。選択中の行自体は挿入先から除く。 */
const startPointerDrag = (event: PointerEvent, itemId: string) => {
  if (!modern || (event.target instanceof Element && event.target.closest(".visibility-button"))) return;
  drag.start(event, {
    move: (pointer, first) => {
      if (first) beginDrag(itemId);
      const container = list.value;
      if (!container) return;
      const bounds = container.getBoundingClientRect();
      if (pointer.clientY < bounds.top + 16) container.scrollTop -= 12;
      else if (pointer.clientY > bounds.bottom - 16) container.scrollTop += 12;
      const row = document.elementFromPoint(pointer.clientX, pointer.clientY)?.closest<HTMLElement>("[data-item-id]");
      const id = row?.dataset.itemId;
      if (!row || !id || !container.contains(row) || draggingItemIdSet.value.has(id)) {
        dropTargetId.value = undefined;
        return;
      }
      const rect = row.getBoundingClientRect();
      dropTargetId.value = id;
      dropPosition.value = pointer.clientY < rect.y + rect.height / 2 ? "before" : "after";
    },
    finish: () => {
      if (dropTargetId.value) commitDrop(dropTargetId.value);
    },
    cancel: clearDragState
  });
};
</script>

<template>
  <div ref="list" class="layer-panel" :class="{ modern }" data-testid="layer-panel">
    <ul v-if="layerItems.length" class="layer-list" role="list">
      <li
        v-for="item in layerItems"
        :key="item.id"
        class="layer-item"
        :data-item-id="item.id"
        :class="{
          'is-selected': selectedItemIdSet.has(item.id),
          'is-hidden': hiddenItemIdSet.has(item.id),
          'is-dragging': draggingItemIdSet.has(item.id),
          'is-drop-before':
            dropTargetId === item.id && dropPosition === 'before',
          'is-drop-after':
            dropTargetId === item.id && dropPosition === 'after',
        }"
        :draggable="!modern"
        @pointerdown="startPointerDrag($event, item.id)"
        @click.capture="drag.guardClick"
        @dragstart="onDragStart($event, item.id)"
        @dragover="onDragOver($event, item.id)"
        @drop="onDrop($event, item.id)"
        @dragend="clearDragState"
      >
        <StudioIcon v-if="modern" name="dragDots" />
        <span v-else class="drag-handle" aria-hidden="true">⠿</span>
        <button
          class="layer-select"
          type="button"
          :aria-pressed="selectedItemIdSet.has(item.id)"
          @click="onSelect(item.id, $event)"
        >
          <template v-if="modern">
            <ItemThumbnail :item="item" />
            <span class="item-label" :title="itemName(item)">{{ itemName(item) }}</span>
            <span class="item-meta" :title="hints.get(item.id)">{{ hints.get(item.id) }}</span>
          </template>
          <template v-else>
          <ItemThumbnail v-if="item.type === 'decoration'" :item="item" />
          <img v-else-if="item.type === 'mouse'" src="@/assets/inspector/mouseMuted.svg?url" alt="" />
          <img v-else-if="selectedItemIdSet.has(item.id)" src="@/assets/inspector/keySelected.svg?url" alt="" />
          <img v-else src="@/assets/inspector/keyMuted.svg?url" alt="" />
          <span class="item-copy">
            <span class="item-label" :title="getLayerItemLabel(item)">{{ getLayerItemLabel(item) }}</span>
            <span class="item-meta">{{ item.width }} × {{ item.height }}</span>
          </span>
          </template>
        </button>
        <button
          class="visibility-button"
          type="button"
          :aria-label="
            hiddenItemIdSet.has(item.id)
              ? `${getLayerItemLabel(item)}を編集画面に表示`
              : `${getLayerItemLabel(item)}を編集画面で非表示`
          "
          :aria-pressed="!hiddenItemIdSet.has(item.id)"
          @click.stop="emit('toggleVisibility', item.id)"
          @dragstart.prevent.stop
        >
          <StudioIcon v-if="modern" :name="hiddenItemIdSet.has(item.id) ? 'reveal' : 'visible'" />
          <Icon v-else-if="hiddenItemIdSet.has(item.id)" icon="mingcute:eye-close-line" aria-hidden="true" />
          <img v-else src="@/assets/inspector/eye.svg?url" alt="" />
        </button>
      </li>
    </ul>
    <p v-else class="empty-state">レイヤーはありません</p>
  </div>
</template>

<style scoped lang="scss">
.layer-panel {
  flex: 1 1 auto;
  width: 100%;
  min-height: 0;
  overflow-y: auto;
}

.layer-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.layer-item {
  position: relative;
  display: grid;
  grid-template-columns: 9px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 8px;
  padding: 0 12px 0 16px;
  height: 34px;
  cursor: grab;
  user-select: none;

  &:hover { background: #ffffff09; }
  &.is-selected {
    background: var(--kmsk-selection);
  }

  &.is-hidden .layer-select {
    opacity: 0.5;
  }

  &.is-dragging {
    opacity: 0.38;
  }

  &.is-drop-before::before,
  &.is-drop-after::after {
    position: absolute;
    right: 0;
    left: 0;
    z-index: 1;
    height: 2px;
    content: "";
    background: var(--kmsk-accent);
    border-radius: 999px;
    box-shadow: 0 0 0 1px rgba(25, 25, 25, 0.8);
  }

  &.is-drop-before::before {
    top: -1px;
  }

  &.is-drop-after::after {
    bottom: -1px;
  }

  &:active {
    cursor: grabbing;
  }
}

.drag-handle, .item-meta { color: var(--panel-muted); }
.layer-select, .visibility-button {
  display: flex;
  min-width: 0;
  align-items: center;
  height: 100%;
  padding: 0;
  border: 0;
  gap: 8px;
  color: inherit;
  background: transparent;
}
.item-copy { display: flex; flex: 1; min-width: 0; align-items: center; gap: 8px; }
.item-label { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.item-meta { margin-left: auto; flex: none; font-size: 11px; }
.visibility-button {
  justify-content: center;
  height: 24px;
  font-size: 16px;
  border-radius: 5px;
  &:hover { background: #ffffff12; }
}
.empty-state {
  margin: 0;
  padding: 32px 16px;
  color: #929ca3;
  font-size: 12px;
  text-align: center;
}
.modern {
  --kmsk-selection: var(--soft);
  --kmsk-accent: var(--accent);
  --panel-muted: var(--muted);
  scrollbar-width: thin;
  padding-right: 4px;
  .layer-item {
    touch-action: none;
    height: 36px; grid-template-columns: 24px minmax(0, 1fr) 36px; padding: 0; border-radius: 8px; gap: 4px;
    &:not(.is-selected):hover { background: var(--paper); }
    &.is-selected .item-label { color: var(--accent); font-weight: 700; }
    &.is-drop-before::before, &.is-drop-after::after { box-shadow: none; pointer-events: none; }
  }
  .layer-select { cursor: grab; font-size: 14px; & > * { pointer-events: none; } }
  .item-meta { max-width: 55%; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; font-size: 12px; }
  .visibility-button {
    width: 36px; height: 36px; cursor: pointer;
    &:hover { background: #2856d512; }
  }
}
</style>
