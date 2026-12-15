<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { NineSliceInsets } from "@shared/types";
import { getStoredImageSource } from "@shared/imageAssets";
import { clampNineSliceInsets, MAX_NINE_SLICE_INSET, type ImageDimensions } from "@shared/keyAppearance";
import KeyboardKeySurface from "@/components/KeyboardKeySurface.vue";
import InspectorNumber from "./InspectorNumber.vue";

/** 元画像の座標で四辺と伸縮結果を編集する。 */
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

/** 読み込んだ元画像に収まる範囲にガイドを調整する。 */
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
/** 元画像の寸法から初期ガイドを決める。 */
const toggle = (enabled: boolean | string | number): void => {
  if (!enabled) { emit("update:modelValue", undefined); return; }
  if (!dimensions.value) return;
  const horizontal = Math.min(12, Math.floor(dimensions.value.width / 4));
  const vertical = Math.min(12, Math.floor(dimensions.value.height / 4));
  emit("update:modelValue", { top: vertical, right: horizontal, bottom: vertical, left: horizontal });
};
/** 一辺の編集を反映する。 */
const updateInset = (edge: keyof NineSliceInsets, value: number | null | undefined): void => {
  if (!modelValue || !dimensions.value || typeof value !== "number" || !Number.isFinite(value)) return;
  emit("update:modelValue", clampNineSliceInsets({ ...modelValue, [edge]: value }, dimensions.value));
};
/** 伸縮可能な中央領域を1px以上残す。 */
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
    <section v-if="failed" class="panel-section" role="alert">画像を読み込めません。画像を選び直してください。</section>
    <section v-else-if="inheritsNormal" class="panel-section">
      <h3 class="panel-title">通常と同じ</h3>
      <div class="panel-stack panel-note">
        <span>通常の画像と9-slice設定を使います。</span>
        <span>押下画像を変更すると個別に設定できます。</span>
      </div>
    </section>
    <template v-else>
      <section class="panel-section">
        <h3 class="panel-title">
          9-slice
          <ElSwitch class="panel-end" :model-value="!!modelValue" :disabled="!dimensions"
            :aria-label="`${label}画像の9-slice`" size="small" @change="toggle" />
        </h3>
        <div class="panel-stack">
          <span class="panel-note">{{ modelValue ? "四隅を保って伸縮 ・ 元画像のpx" : "画像全体をキーに合わせて伸縮" }}</span>
          <div v-if="effectiveInsets" class="panel-pair">
            <InspectorNumber v-for="edge in edges" :key="edge.key" :label="`${label}画像の9-slice ${edge.label}`"
              :prefix="edge.label" suffix="px" :value="effectiveInsets[edge.key]"
              :min="0" :max="maxInset(edge.key)" :precision="0" @change="updateInset(edge.key, $event)" />
          </div>
        </div>
      </section>
      <section v-if="effectiveInsets" class="panel-section">
        <h3 class="panel-title">伸縮プレビュー</h3>
        <div class="result-frame">
          <div class="result-preview">
            <KeyboardKeySurface :image-id="imageId" :nine-slice="effectiveInsets" />
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss">
.source-preview, .result-frame {
  display: grid;
  place-items: center;
  width: 100%;
  background: var(--panel-inset);
}
.source-preview { height: 212px; border: 0; padding: 0 16px; }
.source-frame {
  position: relative;
  width: min(100%, calc(112px * var(--source-ratio, 1)));
}
.source-image { display: block; width: 100%; }
.guide { position: absolute; pointer-events: none; border: 0 solid var(--kmsk-accent); }
.type-top, .type-bottom { right: 0; left: 0; border-top-width: 1px; }
.type-top { top: var(--slice-top); }
.type-bottom { bottom: var(--slice-bottom); }
.type-left, .type-right { top: 0; bottom: 0; border-left-width: 1px; }
.type-left { left: var(--slice-left); }
.type-right { right: var(--slice-right); }
.result-frame { height: 120px; margin-top: var(--panel-gap); }
.result-preview { position: relative; width: 234px; height: 48px; }
@media (max-height: 710px) {
  .source-preview { height: 150px; }
}
</style>
