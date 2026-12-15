<script setup lang="ts">
import type { LayoutData } from "@shared/types";
import { createLayoutBackgroundStyle } from "@/utils/layoutBackground";
import InspectorNumber from "./InspectorNumber.vue";
import InspectorColor from "./InspectorColor.vue";

/** 未選択時に表示するキャンバスと背景の設定。 */
const { layout } = defineProps<{ layout: LayoutData }>();
const emit = defineEmits<{
  preview: [patch: Partial<Pick<LayoutData, "width" | "height">>];
  change: [layout: LayoutData];
  openImageDialog: [];
}>();

/** 背景色と画像のうち、操作した項目だけを変更する。 */
const changeBackground = (patch: Partial<LayoutData["background"]>): void => {
  emit("change", { ...layout, background: { ...layout.background, ...patch } });
};
</script>

<template>
  <details open class="panel-section">
    <summary>キャンバス</summary>
    <div class="panel-stack">
      <ElInput id="layout-name" aria-label="レイアウト名" :model-value="layout.name"
        @update:model-value="emit('change', { ...layout, name: $event })">
        <template #prefix><span>名前</span></template>
      </ElInput>
      <div class="panel-pair">
        <InspectorNumber id="layout-w" label="キャンバスの幅" prefix="W" :value="layout.width" @preview="emit('preview', { width: $event })"
          :min="40" :max="4096" @change="emit('change', { ...layout, width: $event })" />
        <InspectorNumber id="layout-h" label="キャンバスの高さ" prefix="H" :value="layout.height" @preview="emit('preview', { height: $event })"
          :min="40" :max="4096" @change="emit('change', { ...layout, height: $event })" />
      </div>
    </div>
  </details>
  <details open class="panel-section">
    <summary>背景</summary>
    <div class="panel-stack">
      <InspectorColor label="背景色" :value="layout.background.color" @change="changeBackground({ color: $event })" />
      <div class="background-preview" :style="createLayoutBackgroundStyle(layout.background)"
        title="背景色の上に、画像をレイアウト全体に合わせて伸縮表示します。" />
      <button class="image-slot" type="button" @click="emit('openImageDialog')">
        <img src="@/assets/inspector/img.svg?url" alt="" />
        {{ layout.background.image ? "背景画像を変更" : "背景画像を選択" }}
        <img v-if="layout.background.image" class="panel-end" src="@/assets/inspector/next.svg?url" alt="" />
        <img v-else class="panel-end" src="@/assets/inspector/plusMuted.svg?url" alt="" />
      </button>
      <button v-if="layout.background.image" class="panel-action panel-end" type="button"
        @click="changeBackground({ image: '' })">割り当てを解除</button>
    </div>
  </details>
</template>

<style scoped lang="scss">
.background-preview {
  aspect-ratio: 560 / 256;
  border-radius: 5px;
  background: var(--layout-background-color) var(--layout-background-image) center / 100% 100% no-repeat;
}
</style>
