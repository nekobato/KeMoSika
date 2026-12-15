<script setup lang="ts">
import { computed } from "vue";
import type { KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import { getStoredImageSource, resolveKeyboardKeyImages } from "@shared/imageAssets";
import { resolveKeyAppearance } from "@shared/keyAppearance";
import KeyboardButton from "@/components/KeyboardButton.vue";
import NineSliceEditor from "./NineSliceEditor.vue";

/** 標準プレビューと通常・押下の画像詳細を切り替える。 */
const { keyData, detail } = defineProps<{ keyData: KeyboardKeyData; detail?: KeyboardKeyImageState }>();
const emit = defineEmits<{
  change: [keyData: KeyboardKeyData];
  openImageDialog: [state: KeyboardKeyImageState];
  openDetail: [state: KeyboardKeyImageState];
}>();
const appearance = computed(() => resolveKeyAppearance(keyData));
const images = computed(() => resolveKeyboardKeyImages(keyData.images));
const states = [
  { state: "keyDefault", label: "通常" }, { state: "keyActive", label: "押下" }
] as const;

/** 描画方式を切り替え、割り当てた画像を保持する。 */
const updateMode = (type: string | number | boolean | undefined): void => {
  if (type !== "standard" && type !== "image") return;
  emit("change", {
    ...keyData,
    appearance: { ...appearance.value, type },
    images: type === "image" ? images.value : keyData.images
  });
};
/** 編集中の状態のガイドだけを更新する。 */
const updateSlices = (state: KeyboardKeyImageState, insets: NineSliceInsets | undefined): void => {
  const nineSlice = { ...appearance.value.nineSlice };
  if (insets) nineSlice[state] = insets;
  else delete nineSlice[state];
  emit("change", { ...keyData, appearance: { ...appearance.value, nineSlice } });
};
</script>

<template>
  <NineSliceEditor v-if="detail" :key="detail"
    :image-id="images[detail] || images.keyDefault" :inherits-normal="!images[detail]"
    :label="detail === 'keyDefault' ? '通常' : '押下'"
    :model-value="appearance.nineSlice?.[detail]"
    @select-image="emit('openImageDialog', detail)"
    @update:model-value="updateSlices(detail, $event)" />
  <details v-else class="panel-section" open>
    <summary>外観</summary>
    <div class="panel-stack">
      <ElRadioGroup :model-value="appearance.type" aria-label="キーの描画方式" @update:model-value="updateMode">
        <ElRadioButton value="standard" title="角丸と枠線の太さを保ちます">標準</ElRadioButton>
        <ElRadioButton value="image">画像</ElRadioButton>
      </ElRadioGroup>
      <div v-if="appearance.type === 'standard'" class="panel-pair">
        <div v-for="entry in states" :key="entry.state" class="state">
          <KeyboardButton class="sample" :key-data="{ ...keyData, x: 0, y: 0, rotation: 0 }"
            :is-down="entry.state === 'keyActive'" disabled tabindex="-1" aria-hidden="true" />
          <span class="panel-note">{{ entry.label }}</span>
        </div>
      </div>
      <template v-else>
        <button v-for="entry in states" :key="entry.state" type="button" class="image-slot"
          :data-detail="entry.state" @click="emit('openDetail', entry.state)">
          <span class="slot-preview">
            <img :src="getStoredImageSource(images[entry.state] || images.keyDefault)" alt="" />
          </span>
          {{ entry.label }}
          <span class="panel-end panel-note">
            {{ !images[entry.state] ? "通常と同じ" : appearance.nineSlice?.[entry.state] ? "9-slice" : "伸縮" }}
          </span>
          <img src="@/assets/inspector/next.svg?url" alt="" />
        </button>
      </template>
    </div>
  </details>
</template>

<style scoped lang="scss">
.state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; height: 74px; }
.state .sample {
  position: relative;
  width: 48px !important;
  height: 48px !important;
  overflow: hidden;
  pointer-events: none;
}
@media (max-height: 710px) {
  .state { flex-direction: row; height: 40px; gap: 10px; }
  .state .sample { width: 40px !important; height: 40px !important; }
}
</style>
