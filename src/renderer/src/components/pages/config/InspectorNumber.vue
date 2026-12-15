<script setup lang="ts">
/** 数値欄の単位と読み上げ名を統一し、空欄は保存しない。 */
defineProps<{
  label: string;
  prefix?: string;
  suffix?: string;
  value: number;
  min: number;
  max: number;
  precision?: number;
}>();
const emit = defineEmits<{ change: [value: number] }>();

/** 値の消去や不完全な入力では元の数値を維持する。 */
const update = (value: number | null | undefined): void => {
  if (typeof value === "number" && Number.isFinite(value)) emit("change", value);
};
</script>

<template>
  <ElInputNumber
    :model-value="value"
    :aria-label="label"
    :title="label"
    :min="min"
    :max="max"
    :precision="precision"
    :controls="false"
    :value-on-clear="value"
    @update:model-value="update"
  >
    <template v-if="prefix || $slots.default" #prefix><slot><span>{{ prefix }}</span></slot></template>
    <template v-if="suffix" #suffix>{{ suffix }}</template>
  </ElInputNumber>
</template>
