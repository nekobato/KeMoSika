<script setup lang="ts">
import { computed } from "vue";
import type { KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import { resolveKeyboardKeyImages } from "@shared/imageAssets";
import { resolveKeyAppearance } from "@shared/keyAppearance";
import KeyboardKeySurface from "@/components/KeyboardKeySurface.vue";
import NineSliceEditor from "./NineSliceEditor.vue";

const { keyData } = defineProps<{ keyData: KeyboardKeyData }>();
const emit = defineEmits<{
  change: [keyData: KeyboardKeyData];
  openImageDialog: [state: KeyboardKeyImageState];
}>();
const appearance = computed(() => resolveKeyAppearance(keyData));
const images = computed(() => resolveKeyboardKeyImages(keyData.images));
const states = [
  { state: "keyDefault", label: "通常" }, { state: "keyActive", label: "押下" }
] as const;

const updateMode = (type: string | number | boolean | undefined): void => {
  if (type !== "standard" && type !== "image") return;
  emit("change", {
    ...keyData,
    appearance: { ...appearance.value, type },
    images: type === "image" ? images.value : keyData.images
  });
};
const updateSlices = (state: KeyboardKeyImageState, insets: NineSliceInsets | undefined): void => {
  const nineSlice = { ...appearance.value.nineSlice };
  if (insets) nineSlice[state] = insets;
  else delete nineSlice[state];
  emit("change", { ...keyData, appearance: { ...appearance.value, nineSlice } });
};
</script>

<template>
  <section class="appearance-config" aria-label="キーの見た目">
    <h3 class="title">キーの見た目</h3>
    <ElRadioGroup class="mode-selector" :model-value="appearance.type" size="small" aria-label="キーの描画方式" @update:model-value="updateMode">
      <ElRadioButton value="standard">標準</ElRadioButton>
      <ElRadioButton value="image">画像</ElRadioButton>
    </ElRadioGroup>
    <p v-if="appearance.type === 'standard'" class="hint">幅や高さを変えても、角丸と枠線の太さを保ちます。</p>
    <div v-if="appearance.type === 'standard'" class="standard-grid">
      <div v-for="entry in states" :key="entry.state">
        <span class="state-label">{{ entry.label }}</span>
        <div class="standard-preview"><KeyboardKeySurface :is-down="entry.state === 'keyActive'" /></div>
      </div>
    </div>
    <template v-else>
      <section v-for="entry in states" :key="`${keyData.id}-${entry.state}`" class="state-card">
        <div class="state-header">
          <h4 class="state-label">{{ entry.label }}</h4>
          <ElButton size="small" text :aria-label="`${entry.label}画像を選択`" @click="emit('openImageDialog', entry.state)">画像を選択</ElButton>
        </div>
        <NineSliceEditor
          :key="images[entry.state]"
          :image-id="images[entry.state] || images.keyDefault"
          :inherits-normal="!images[entry.state]"
          :label="entry.label"
          :model-value="appearance.nineSlice?.[entry.state]"
          @select-image="emit('openImageDialog', entry.state)"
          @update:model-value="updateSlices(entry.state, $event)"
        />
      </section>
    </template>
  </section>
</template>

<style scoped lang="scss">
.appearance-config { display: grid; gap: 12px; }
.title { margin: 0; color: var(--kmsk-text); font-size: 12px; font-weight: 700; }
.mode-selector { display: flex; }
.mode-selector :deep(.el-radio-button) { flex: 1; }
.mode-selector :deep(.el-radio-button__inner) { width: 100%; }
.hint { margin: 0; color: var(--kmsk-text-secondary); font-size: 12px; line-height: 1.5; }
.standard-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.standard-preview { position: relative; height: 48px; margin-top: 8px; }
.state-card { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--kmsk-border-subtle); border-radius: 8px; }
.state-header { display: flex; align-items: center; justify-content: space-between; }
.state-label { margin: 0; color: var(--kmsk-text-secondary); font-size: 12px; font-weight: 600; }
</style>
