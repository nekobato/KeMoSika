<script setup lang="ts">
/** レイヤーと個別編集の切替欄で実際の画像と表示文字を縮小表示する。 */
import { computed } from "vue";
import type { LayoutItemData, MouseButtonCode } from "@shared/types";
import DecorationImage from "@/components/DecorationImage.vue";
import KeyboardButton from "@/components/KeyboardButton.vue";
import Mouse from "@/components/Mouse.vue";

const props = withDefaults(defineProps<{ item: LayoutItemData; size?: number; pressed?: boolean; button?: MouseButtonCode }>(), { size: 24 });
const origin = computed(() => ({ ...props.item, x: 0, y: 0, rotation: 0 }));
const bounds = computed(() => {
  const { width, height } = props.item;
  return {
    width: width + "px", height: height + "px",
    transform: "translate(-50%, -50%) scale(" + props.size / Math.max(width, height, 1) + ")"
  };
});
</script>

<template>
  <span class="thumbnail" :style="{ width: size + 'px', height: size + 'px' }" inert aria-hidden="true">
    <span :style="bounds">
      <KeyboardButton v-if="origin.type === 'key'" :key-data="origin" :is-down="pressed" />
      <DecorationImage v-else-if="origin.type === 'decoration'" :item="origin" />
      <Mouse v-else :data="origin" :states="button ? { buttons: [button], scrollDirections: [] } : undefined" />
    </span>
  </span>
</template>

<style scoped lang="scss">
.thumbnail { flex-shrink: 0; display: block; overflow: hidden; position: relative; pointer-events: none; }
.thumbnail > span { position: absolute; top: 50%; left: 50%; }
</style>
