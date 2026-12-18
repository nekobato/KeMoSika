<script setup lang="ts">
/** 編集用の選択枠や非表示を含めず、保存される向きと重なりで全体を描く。 */
import { computed, ref } from "vue";
import { useResizeObserver } from "@vueuse/core";
import type { LayoutData } from "@shared/types";
import { workBackground, type WorkSurface } from "@/composables/edit/viewport";
import DecorationImage from "@/components/DecorationImage.vue";
import KeyboardButton from "@/components/KeyboardButton.vue";
import Mouse from "@/components/Mouse.vue";

const props = withDefaults(defineProps<{ layout: LayoutData; surface?: WorkSurface; pressed?: boolean; padding?: number }>(), {
  surface: "output", padding: 0
});
const frame = ref<HTMLElement>();
const size = ref({ width: 0, height: 0 });
useResizeObserver(frame, ([entry]) => { size.value = entry.contentRect; });
const style = computed(() => {
  const { width, height, background } = props.layout;
  const zoom = Math.max(0, Math.min(
    (size.value.width - props.padding * 2) / width,
    (size.value.height - props.padding * 2) / height
  ));
  return {
    width: width + "px", height: height + "px", transform: "translate(-50%, -50%) scale(" + zoom + ")",
    ...workBackground(background, props.surface)
  };
});
</script>

<template>
  <div ref="frame" class="sample" role="img" :aria-label="layout.name + ' のプレビュー'">
    <div class="scene" :style="style" inert>
      <template v-for="item in layout.keys" :key="item.id">
        <KeyboardButton v-if="item.type === 'key'" :key-data="item" :is-down="pressed" />
        <DecorationImage v-else-if="item.type === 'decoration'" :item="item" />
        <Mouse v-else :data="item" />
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
.sample { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 8px; }
/* 原寸で四辺を合成してから縮小し、境界の透けを防ぐ。 */
.scene:has(:deep(.is-sliced)) { will-change: transform; }
.scene {
  position: absolute;
  top: 50%;
  left: 50%;
  overflow: hidden;
  background: var(--layout-background-color) var(--layout-background-image) center / 100% 100% no-repeat;
}
</style>
