<script setup lang="ts">
import { ref, watch } from "vue";

/** 色見本と16進数の入力欄を同期する。 */
const { value, label } = defineProps<{ value: string; label: string }>();
const emit = defineEmits<{ change: [color: string] }>();
const invalid = ref(false);
const draft = ref(value.replace(/^#/, "").toUpperCase());

/** 検証済みの色だけを保存する。 */
const change = (input: string | null): void => {
  if (input === null) return;
  const hex = input.trim().replace(/^#/, "");
  invalid.value = !/^[0-9a-f]{6}$/i.test(hex);
  if (invalid.value) return;
  draft.value = hex.toUpperCase();
  if (value.toLowerCase() !== "#" + hex.toLowerCase()) emit("change", "#" + hex);
};

/** 選択変更や取り消しで外部の値が変わったら未確定入力も戻す。 */
const reset = (): void => {
  draft.value = value.replace(/^#/, "").toUpperCase();
  invalid.value = false;
};
watch(() => value, reset);
</script>

<template>
  <div>
    <ElInput
      v-model="draft" @keydown.esc="reset" @input="invalid = false"
      :aria-label="label + 'のカラーコード'" :aria-invalid="invalid"
      @change="change"
    >
      <template #prefix>
        <ElColorPicker
          :model-value="value" :aria-label="label" color-format="hex"
          @change="change"
        />
      </template>
    </ElInput>
    <p v-if="invalid" role="alert">色は6桁の16進数で入力してください。</p>
  </div>
</template>

<style scoped lang="scss">
:deep(.el-color-picker), :deep(.el-color-picker__trigger) {
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
}
:deep(.el-color-picker__color) { border: 0; }
:deep(.el-color-picker__color-inner) { border-radius: 3px; }
:deep(.el-color-picker__icon) { display: none; }
p { color: #ed9da7; margin: 4px 0 0; }
</style>
