<script setup lang="ts">
/** OS のウィンドウ操作域を避ける、ホームとエディタ共通のタイトルバー。 */
import StudioIcon from "./StudioIcon.vue";
defineProps<{ name?: string; editable?: boolean }>();
defineEmits<{ menu: [] }>();
</script>

<template>
  <header class="studio-bar">
    <div class="brand"><img src="@/assets/editor/brand.png" alt="" draggable="false" />KeMoSika</div>
    <i v-if="name" />
    <button v-if="editable" type="button" class="studio-button menu" :title="name" aria-haspopup="dialog"
      :aria-label="'レイアウトメニュー ' + name" @click="$emit('menu')">
      <span>{{ name }}</span><StudioIcon name="down" />
    </button>
    <strong v-else class="name" :title="name">{{ name }}</strong>
    <div class="actions"><slot /></div>
  </header>
</template>

<style scoped lang="scss">
.studio-bar {
  background: white;
  display: flex;
  align-items: center;
  height: 68px;
  padding-left: max(env(titlebar-area-x, 0px), 92px);
  padding-right: max(20px, calc(100vw - env(titlebar-area-width, 100vw) - env(titlebar-area-x, 0px) + 12px));
  min-width: 0;
  border-bottom: 1px solid var(--line);
  -webkit-app-region: drag;
  i { display: block; width: 1px; height: 28px; background: var(--line); margin-left: 16px; }
  .brand { display: flex; align-items: center; gap: 8px; font-size: 21px; letter-spacing: -0.6px; font-weight: 750; }
  .name, .menu span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .name { margin-left: 16px; }
  .menu { flex-shrink: 1; min-width: 60px; max-width: min(34vw, 460px); }
  .actions { flex-shrink: 0; margin-left: auto; display: flex; align-items: center; gap: 8px; padding-left: 12px; }
  @media (max-width: 1040px) and (display-mode: window-controls-overlay) {
    .brand { font-size: 0; gap: 0; }
    .actions { gap: 4px; padding-left: 4px; }
    .menu { padding: 0 8px; }
  }
}
</style>
