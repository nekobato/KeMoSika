<script setup lang="ts">
/** キャンバスの横幅を確保し、一覧・詳細が必要な間だけ右側を使う。 */
defineProps<{ panel?: boolean; shelved?: boolean }>();
</script>

<template>
  <div class="studio editor" :class="{ open: panel && !shelved }">
    <slot name="header" />
    <div class="board"><slot name="main" /></div>
    <div class="tray"><slot name="tray" /></div>
    <aside v-if="panel" v-show="!shelved"><slot name="panel" /></aside>
    <slot name="dialog" />
  </div>
</template>

<style scoped lang="scss">
.editor {
  display: grid;
  grid-template-rows: 68px minmax(0, 1fr) auto;
  grid-template-columns: minmax(0, 1fr);
  &.open { grid-template-columns: minmax(0, 1fr) 336px; }
  :deep(.studio-bar) { grid-row: 1; grid-column: 1 / -1; }
  .board { grid-column: 1; grid-row: 2; overflow: hidden; }
  .tray { grid-column: 1; grid-row: 3; min-width: 0; background: white; border-top: 1px solid var(--line); }
  aside { grid-column: 2; grid-row: 2 / -1; background: white; border-left: 1px solid var(--line); min-height: 0; overflow: hidden; }
}
</style>
