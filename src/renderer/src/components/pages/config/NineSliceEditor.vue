<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { NineSliceInsets } from "@shared/types";
import { getStoredImageSource } from "@shared/imageAssets";
import { clampNineSliceInsets, MAX_NINE_SLICE_INSET, type ImageDimensions } from "@shared/keyAppearance";
import KeyboardKeySurface from "@/components/KeyboardKeySurface.vue";

const { imageId, inheritsNormal, label, modelValue } = defineProps<{
  imageId: string;
  inheritsNormal: boolean;
  label: string;
  modelValue?: NineSliceInsets;
}>();
const emit = defineEmits<{
  selectImage: [];
  "update:modelValue": [value: NineSliceInsets | undefined];
}>();
const dimensions = ref<ImageDimensions>();
const failed = ref(false);
const edges = [
  { key: "top", label: "上" }, { key: "right", label: "右" },
  { key: "bottom", label: "下" }, { key: "left", label: "左" }
] as const;

watch(() => imageId, () => {
  dimensions.value = undefined;
  failed.value = false;
});
const effectiveInsets = computed(() => !inheritsNormal && modelValue && dimensions.value
  ? clampNineSliceInsets(modelValue, dimensions.value)
  : undefined);
const sourceStyle = computed(() => {
  if (!dimensions.value) return {};
  const { width, height } = dimensions.value;
  const insets = effectiveInsets.value;
  return {
    "--source-ratio": `${width / height}`,
    "--slice-top": `${(insets?.top ?? 0) / height * 100}%`,
    "--slice-right": `${(insets?.right ?? 0) / width * 100}%`,
    "--slice-bottom": `${(insets?.bottom ?? 0) / height * 100}%`,
    "--slice-left": `${(insets?.left ?? 0) / width * 100}%`
  };
});

const onLoad = (event: Event): void => {
  const image = event.target as HTMLImageElement;
  if (!image.naturalWidth || !image.naturalHeight) {
    failed.value = true;
    return;
  }
  dimensions.value = { width: image.naturalWidth, height: image.naturalHeight };
  if (!inheritsNormal && modelValue) {
    const clamped = clampNineSliceInsets(modelValue, dimensions.value);
    if (edges.some(({ key }) => modelValue[key] !== clamped[key])) emit("update:modelValue", clamped);
  }
};
const toggle = (enabled: boolean | string | number): void => {
  if (!enabled) { emit("update:modelValue", undefined); return; }
  if (!dimensions.value) return;
  const horizontal = Math.min(12, Math.floor(dimensions.value.width / 4));
  const vertical = Math.min(12, Math.floor(dimensions.value.height / 4));
  emit("update:modelValue", { top: vertical, right: horizontal, bottom: vertical, left: horizontal });
};
const updateInset = (edge: keyof NineSliceInsets, value: number | null | undefined): void => {
  if (!modelValue || !dimensions.value || typeof value !== "number" || !Number.isFinite(value)) return;
  emit("update:modelValue", clampNineSliceInsets({ ...modelValue, [edge]: value }, dimensions.value));
};
const maxInset = (edge: keyof NineSliceInsets): number => {
  if (!dimensions.value || !modelValue) return 0;
  const opposite = { top: "bottom", right: "left", bottom: "top", left: "right" } as const;
  const size = edge === "top" || edge === "bottom" ? dimensions.value.height : dimensions.value.width;
  return Math.max(0, Math.min(MAX_NINE_SLICE_INSET, size - 1 - modelValue[opposite[edge]]));
};
</script>

<template>
  <div class="slice-editor">
    <button
      type="button"
      class="source-preview"
      :aria-label="`${label}画像を選択`"
      @click="emit('selectImage')"
    >
      <span v-if="!failed" class="source-frame" :style="sourceStyle">
        <img
          :key="imageId"
          class="source-image"
          :src="getStoredImageSource(imageId)"
          alt=""
          @load="onLoad"
          @error="failed = true"
        />
        <template v-if="effectiveInsets">
          <i class="guide type-top" aria-hidden="true" />
          <i class="guide type-right" aria-hidden="true" />
          <i class="guide type-bottom" aria-hidden="true" />
          <i class="guide type-left" aria-hidden="true" />
        </template>
      </span>
    </button>
    <p v-if="failed" class="hint" role="alert">画像を読み込めません。画像を選び直してください。</p>
    <p v-if="inheritsNormal" class="hint">通常画像と同じ画像・9-slice設定を使用します。</p>
    <template v-else>
      <label class="slice-toggle">
        <span>9-slice</span>
        <ElSwitch
          :model-value="!!modelValue"
          :disabled="!dimensions || failed"
          :aria-label="`${label}画像の9-slice`"
          size="small"
          @change="toggle"
        />
      </label>
      <p class="hint">{{ modelValue ? '四隅を保ち、辺と中央だけを伸ばします。幅は元画像のpxです。' : '画像全体をキーの大きさに合わせて伸ばします。' }}</p>
    </template>
    <template v-if="effectiveInsets">
      <div class="inset-grid">
        <label v-for="edge in edges" :key="edge.key" class="inset-field">
          <span>{{ edge.label }}</span>
          <ElInputNumber
            :model-value="effectiveInsets[edge.key]"
            :min="0" :max="maxInset(edge.key)" :precision="0" :value-on-clear="0"
            :controls="false" size="small"
            :aria-label="`${label}画像の9-slice ${edge.label}`"
            @update:model-value="updateInset(edge.key, $event)"
          />
        </label>
      </div>
      <span class="hint">伸縮プレビュー</span>
      <div class="result-preview">
        <KeyboardKeySurface :image-id="imageId" :nine-slice="effectiveInsets" />
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.slice-editor { display: grid; gap: 8px; }
.slice-toggle { display: flex; align-items: center; justify-content: space-between; font-size: 12px; }
.hint { margin: 0; color: var(--kmsk-text-secondary); font-size: 11px; line-height: 1.5; }
.source-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  height: 76px;
  padding: 4px;
  cursor: pointer;
  background: var(--kmsk-surface-field);
  border: 1px solid var(--kmsk-border);
  border-radius: 6px;

  &:focus-visible {
    outline: 2px solid var(--kmsk-accent);
    outline-offset: 2px;
  }
}
.source-frame {
  position: relative;
  width: min(100%, calc(66px * var(--source-ratio, 1)));
}
.source-image {
  display: block;
  width: 100%;
  height: auto;
}
.guide { position: absolute; pointer-events: none; border: 0 dashed var(--kmsk-accent); }
.type-top, .type-bottom { right: 0; left: 0; border-top-width: 1px; }
.type-top { top: var(--slice-top); }
.type-bottom { bottom: var(--slice-bottom); }
.type-left, .type-right { top: 0; bottom: 0; border-left-width: 1px; }
.type-left { left: var(--slice-left); }
.type-right { right: var(--slice-right); }
.inset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.inset-field { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.inset-field :deep(.el-input-number) { width: 100%; min-width: 0; }
.result-preview { position: relative; height: 48px; }
</style>
