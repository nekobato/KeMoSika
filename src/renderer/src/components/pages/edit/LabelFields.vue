<script setup lang="ts">
/** キーの座標とは独立した文字サイズと中心からの位置。 */
import type { KeyboardKeyTextData } from "@shared/types";
import InspectorNumber from "../config/InspectorNumber.vue";

defineProps<{ text: KeyboardKeyTextData }>();
defineEmits<{ preview: [patch: Partial<KeyboardKeyTextData>]; change: [patch: Partial<KeyboardKeyTextData>] }>();
</script>

<template>
  <div class="studio-group label-fields">
    <div class="label-line">
      <slot name="font" />
      <InspectorNumber label="文字サイズ" prefix="Aa" suffix="px" :value="text.size" :min="10" :max="99" :precision="0"
        @preview="$emit('preview', { size: $event })" @change="$emit('change', { size: $event })" />
    </div>
    <slot />
    <div class="studio-split">
      <InspectorNumber v-for="axis in (['x', 'y'] as const)" :key="axis" :label="'文字の' + axis.toUpperCase() + '座標'"
        :prefix="axis.toUpperCase()" :value="text[axis] ?? 0" :min="-4096" :max="4096" :precision="3"
        @preview="$emit('preview', { [axis]: $event })" @change="$emit('change', { [axis]: $event })" />
    </div>
    <small>X と Y はキーの中央からの距離です。</small>
  </div>
</template>

<style scoped lang="scss">
.label-fields {
  --kmsk-accent: var(--accent);
  .label-line { display: grid; grid-template-columns: minmax(0, 1fr) 112px; gap: 8px; align-items: center; }
  :deep(.el-input__wrapper), :deep(.el-select__wrapper) { min-height: 40px; border-radius: 8px; }
  :deep(.el-input__inner) { text-align: right; color: var(--ink); font-size: 15px; }
  :deep(.number-label), :deep(.el-input__suffix), small { color: var(--muted); }
  small { font-size: 13px; }
}
</style>
