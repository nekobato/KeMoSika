<script setup lang="ts">
/** インスペクタと配置ダイアログの共通座標入力。ラベルの横ドラッグにも対応する。 */
import type { Geometry } from "@/composables/edit/selection";
import InspectorNumber from "../config/InspectorNumber.vue";

defineProps<{ value: Partial<Geometry> & Pick<Geometry, "x" | "y"> }>();
defineEmits<{ change: [patch: Partial<Geometry>]; preview: [patch: Partial<Geometry>] }>();
const fields = [
  ["x", "X", "X座標", -4096, 4096],
  ["y", "Y", "Y座標", -4096, 4096],
  ["width", "幅", "幅", 1, 4096],
  ["height", "高さ", "高さ", 1, 4096],
  ["rotation", "回転", "回転", -360, 360]
] as const;
</script>

<template>
  <div class="studio-split geometry">
    <template v-for="[key, prefix, label, min, max] in fields" :key="key">
      <InspectorNumber v-if="value[key] !== undefined" :value="value[key]!" :label="label" :prefix="prefix"
        :angle="key === 'rotation'" :suffix="key === 'rotation' ? '°' : ''" :min="min" :max="max" :precision="3"
        @preview="$emit('preview', { [key]: $event })" @change="$emit('change', { [key]: $event })" />
    </template>
    <slot />
  </div>
</template>

<style scoped lang="scss">
.geometry {
  --kmsk-accent: var(--accent);
  :deep(.el-input__wrapper) { height: 40px; padding: 0 12px; border-radius: 8px; }
  :deep(.el-input__inner) { color: var(--ink); font-variant-numeric: tabular-nums; font-size: 15px; text-align: right; }
  :deep(.number-label) { color: var(--muted); height: 36px; font-weight: 600; }
  :deep(.el-input__suffix) { color: var(--muted); }
}
</style>
