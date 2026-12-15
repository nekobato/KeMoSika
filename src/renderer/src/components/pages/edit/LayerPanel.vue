<script setup lang="ts">
import type { LayoutItemData } from "@shared/types";
import { Icon } from "@iconify/vue";
import { computed, ref } from "vue";
import {
  getLayerItemLabel,
  getLayerItems,
  moveLayerItems,
  type LayerDropPosition,
  type LayerSelectionRequest,
} from "@/utils/layerOrder";

const { items, selectedItemIds, hiddenItemIds } = defineProps<{
  items: LayoutItemData[];
  selectedItemIds: string[];
  hiddenItemIds: string[];
}>();

const emit = defineEmits<{
  reorder: [orderedItemIds: string[]];
  select: [request: LayerSelectionRequest];
  toggleVisibility: [itemId: string];
}>();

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

const onDragStart = (event: DragEvent, itemId: string): void => {
  const isSelected = selectedItemIdSet.value.has(itemId);
  draggingItemIds.value = isSelected ? [...selectedItemIds] : [itemId];

  if (!isSelected) {
    emit("select", { itemId, additive: false, range: false });
  }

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
</script>

<template>
  <div class="layer-panel" data-testid="layer-panel">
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
        draggable="true"
        @dragstart="onDragStart($event, item.id)"
        @dragover="onDragOver($event, item.id)"
        @drop="onDrop($event, item.id)"
        @dragend="clearDragState"
      >
        <span class="drag-handle" aria-hidden="true">⠿</span>
        <button
          class="layer-select"
          type="button"
          :aria-pressed="selectedItemIdSet.has(item.id)"
          @click="onSelect(item.id, $event)"
        >
          <img v-if="item.type === 'mouse'" src="@/assets/inspector/mouseMuted.svg?url" alt="" />
          <img v-else-if="selectedItemIdSet.has(item.id)" src="@/assets/inspector/keySelected.svg?url" alt="" />
          <img v-else src="@/assets/inspector/keyMuted.svg?url" alt="" />
          <span class="item-copy">
            <span class="item-label" :title="getLayerItemLabel(item)">{{ getLayerItemLabel(item) }}</span>
            <span class="item-meta">{{ item.width }} × {{ item.height }}</span>
          </span>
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
          <Icon v-if="hiddenItemIdSet.has(item.id)" icon="mingcute:eye-close-line" aria-hidden="true" />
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
</style>
