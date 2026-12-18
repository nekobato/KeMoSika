<script setup lang="ts">
/** トレイと画像選択で同じ名前とサムネイルを表示する。 */
import { computed } from "vue";
import { getStoredImageSource } from "@shared/imageAssets";
import type { LayoutItemImage } from "@shared/types";
import { assetLabels } from "@/composables/edit/imageRequest";
const props = defineProps<{ images: LayoutItemImage[]; active?: string; tray?: boolean }>();
const labels = computed(() => assetLabels(props.images));
defineEmits<{ choose: [image: LayoutItemImage] }>();
</script>

<template>
  <div class="tiles" :class="{ tray }">
    <button v-for="item in images" :key="item.id" class="tile" :aria-label="labels.get(item.id) + (tray ? ' を見る' : ' を選択')"
      :aria-current="item.id === active" :title="labels.get(item.id)" @click="$emit('choose', item)">
      <div class="checker"><img :src="getStoredImageSource(item.id)" alt="" loading="lazy" draggable="false" /></div>
      <span>{{ labels.get(item.id) }}</span>
    </button>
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
.tray .tile { flex: 0 0 156px; width: 156px; }
.tray .checker { height: 80px; border-radius: 8px; border-color: var(--line); border-width: 1px; background: repeating-conic-gradient(#eef2f8 0 25%, white 0 50%) 0/20px 20px; }
</style>
