<script setup lang="ts">
/** 編集ダイアログの見出しと確定欄を固定し、本文だけをスクロールする。 */
withDefaults(defineProps<{
  title: string;
  icon?: string;
  width?: number;
  context?: string;
  busy?: boolean;
}>(), { width: 584 });
defineEmits<{ cancel: [] }>();
</script>

<template>
  <ElDialog :model-value="true" :width="width" :title="title" :show-close="false"
    :close-on-press-escape="!busy" :close-on-click-modal="false" align-center append-to-body class="editor-dialog"
    @close="$emit('cancel')">
    <template #header="{ titleId }">
      <span v-if="icon" class="editor-dialog__icon"><img :src="icon" alt="" /></span>
      <h2 :id="titleId">{{ title }}</h2>
      <div v-if="$slots.tools" class="editor-dialog__tools"><slot name="tools" /></div>
      <button type="button" :disabled="busy" class="editor-dialog__close" aria-label="閉じる" @click="$emit('cancel')">
        <img src="@/assets/editor/close.svg?url" alt="" />
      </button>
    </template>
    <div v-if="context" class="editor-dialog__context">{{ context }}</div>
    <slot />
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </ElDialog>
</template>

<style lang="scss">
.el-dialog.editor-dialog {
  --el-text-color-primary: #162843;
  --el-text-color-regular: #425777;
  --el-border-color: #cad8eb;
  --el-color-primary: #2856d5;
  color-scheme: light;
  display: flex;
  flex-direction: column;
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 48px);
  border-radius: 16px;
  padding: 0;
  overflow: hidden;
  color: #162843;
  background: white;
  font: 500 14px/1.6 system-ui, sans-serif;
  .el-dialog__header, .el-dialog__footer {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 20px 28px;
    flex-shrink: 0;
  }
  .el-dialog__header h2 { font-size: 20px; font-weight: 700; margin: 0; }
  .editor-dialog__icon, .editor-dialog__close {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 10px;
    background: #eaf0ff;
  }
  .editor-dialog__close {
    margin-left: auto;
    background: transparent;
    cursor: pointer;
    &:hover { background: #f2f5fa; }
  }
  .editor-dialog__tools { display: flex; gap: 12px; align-items: center; margin-left: auto; }
  .editor-dialog__tools + .editor-dialog__close { margin-left: 0; }
  .editor-dialog__context {
    color: #2856d5;
    font-weight: 700;
    margin-bottom: 12px;
    overflow-wrap: anywhere;
  }
  .el-dialog__body { padding: 4px 28px; min-height: 0; overflow: auto; color: #162843; }
  .el-dialog__footer {
    justify-content: space-between;
    .el-button { min-width: 120px; height: 40px; border-radius: 8px; font-size: 15px; }
  }
}
</style>
