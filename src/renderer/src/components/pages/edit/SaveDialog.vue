<script setup lang="ts">
/** 保存に失敗したときも、入力した内容と元の移動先を保持する。 */
import EditorDialog from "./EditorDialog.vue";
import retry from "@/assets/editor/retry.svg?url";
import check from "@/assets/editor/check.svg?url";

defineProps<{ name?: string; failed: boolean; advice?: string }>();
defineEmits<{ cancel: []; retry: [] }>();
</script>

<template>
  <EditorDialog :title="failed ? '変更を保存できませんでした' : '保存しています'"
    :icon="failed ? retry : check" :context="name" @cancel="$emit('cancel')">
    <div v-if="failed" role="alert" class="save-error">
      <img src="@/assets/editor/saveFolder.svg?url" alt="" />
      {{ advice ?? "保存先に書き込めません。空き容量やアクセス権を確認して、もう一度お試しください。" }}
    </div>
    <div v-else class="save-pending" role="status">
      変更を保存しています…
      <progress aria-label="保存中"></progress>
    </div>
    <p>{{ failed ? "編集中の内容はそのまま残っています。" : "保存が完了するまでお待ちください。" }}</p>
    <template #footer>
      <ElButton text @click="$emit('cancel')">{{ failed ? "編集を続ける" : "編集に戻る" }}</ElButton>
      <ElButton v-if="failed" type="primary" @click="$emit('retry')">再試行</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.save-error { background: #fff1f2; color: #b42136; display: flex; align-items: center; gap: 12px; padding: 16px; border-radius: 10px; }
.save-pending { display: grid; text-align: center; gap: 16px; padding: 24px 56px; background: #f4f7fb; border-radius: 10px; }
progress { width: 100%; height: 8px; }
p { text-align: center; margin: 12px 0 0; color: #536a88; }
</style>
