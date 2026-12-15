<script setup lang="ts">
import { computed } from "vue";
import type { KeyActivationMode } from "@shared/types";

const { modelValue } = defineProps<{
  modelValue: KeyActivationMode;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: KeyActivationMode];
}>();

const description = computed(() =>
  modelValue === "all"
    ? "登録したキーをすべて同時に押すと反応します。"
    : "登録したキーのどれか1つを押すと反応します。"
);

/** 選択可能な条件だけを親に通知する。 */
const onChange = (value: string | number | boolean): void => {
  if (value === "any" || value === "all") {
    emit("update:modelValue", value);
  }
};
</script>

<template>
  <div class="condition" :title="description">
    <span class="panel-note">反応条件</span>
    <ElRadioGroup :model-value="modelValue" aria-label="反応条件" :aria-description="description" @change="onChange">
      <ElRadioButton value="any">いずれか（OR）</ElRadioButton>
      <ElRadioButton value="all">すべて同時（AND）</ElRadioButton>
    </ElRadioGroup>
  </div>
</template>

<style scoped lang="scss">
.condition { display: grid; gap: var(--panel-gap); }
</style>
