<script setup lang="ts">
/** トレイと画像選択で同じ名前とサムネイルを表示する。 */
import { computed, ref } from "vue";
import { getStoredImageSource } from "@shared/imageAssets";
import type { LayoutItemImage } from "@shared/types";
import { usePointerDrag } from "@/composables/edit/usePointerDrag";
import type { ImageDimensions } from "@shared/keyAppearance";
import { assetLabels } from "@/composables/edit/imageRequest";
const props = defineProps<{ images: LayoutItemImage[]; active?: string; tray?: boolean }>();
const labels = computed(() => assetLabels(props.images));
const emit = defineEmits<{
  choose: [image: LayoutItemImage];
  place: [image: LayoutItemImage, size: ImageDimensions, pointer: PointerEvent];
}>();
const gesture = usePointerDrag();
const ghost = ref<{ x: number; y: number; id: string }>();

/** 閲覧や既存画像の差し替えとは分け、トレイからの明示的なドラッグだけを配置に使う。 */
const drag = (event: PointerEvent, image: LayoutItemImage) => {
  if (!props.tray || !(event.currentTarget instanceof HTMLButtonElement)) return;
  const preview = event.currentTarget.querySelector("img");
  if (!preview?.naturalWidth || !preview.naturalHeight) return;
  const size = { width: preview.naturalWidth, height: preview.naturalHeight };
  gesture.start(event, {
    move: pointer => { ghost.value = { x: pointer.clientX, y: pointer.clientY, id: image.id }; },
    finish: pointer => emit("place", image, size, pointer),
    cancel: () => { ghost.value = undefined; }
  });
};
</script>

<template>
  <div class="tiles" :class="{ tray }">
    <button v-for="item in images" :key="item.id" class="tile" :aria-label="labels.get(item.id) + (tray ? ' を見る' : ' を選択')"
      :aria-current="item.id === active" :title="tray ? labels.get(item.id) + '　ドラッグで飾りを配置' : labels.get(item.id)"
      @click.capture="gesture.guardClick" @dragstart.prevent @pointerdown="drag($event, item)" @click="emit('choose', item)">
      <div class="checker"><img :src="getStoredImageSource(item.id)" alt="" loading="lazy" draggable="false" /></div>
      <span>{{ labels.get(item.id) }}</span>
    </button>
    <img v-if="ghost" class="ghost" :src="getStoredImageSource(ghost.id)" alt=""
      :style="{ left: ghost.x + 'px', top: ghost.y + 'px' }" />
  </div>
</template>

<style scoped lang="scss">
.tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; max-height: min(36vh, 300px); overflow: auto; scrollbar-width: thin; }
.tile {
  color: var(--ink); display: grid; background: transparent; padding: 0; border: 0; gap: 8px; min-width: 0; cursor: pointer;
  .checker { border: 2px solid transparent; border-radius: 12px; height: 100px; background-color: var(--paper); }
  img { width: 100%; height: 100%; object-fit: contain; padding: 8px; }
  span { font-size: 14px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
  &:hover, &[aria-current=true] { color: var(--accent); .checker { border-color: var(--accent); } }
}
.tray { display: flex; gap: 16px; align-items: center; overflow-x: auto; padding: 16px 20px; }
.ghost {
  position: fixed; pointer-events: none; z-index: 40; width: 80px; height: 80px; object-fit: contain;
  transform: translate(-50%, -50%); opacity: 0.85;
}
.tray .tile { cursor: grab; touch-action: none; flex: 0 0 156px; width: 156px; }
.tray .tile[aria-current=true] .checker, .tray .tile:hover .checker { box-shadow: inset 0 0 0 1px var(--accent); }
.tray .checker { height: 80px; border-radius: 8px; border-color: var(--line); border-width: 1px; background: repeating-conic-gradient(#eef2f8 0 25%, white 0 50%) 0/20px 20px; }
</style>
