<script setup lang="ts">
/** 現在の個別編集、選択、全体のうち、確定した範囲だけを試着に返す。 */
import { computed, ref } from "vue";
import type { StyleTargets, StyleScope } from "@/composables/edit/styleTrial";
import EditorDialog from "./EditorDialog.vue";
import StudioIcon from "./StudioIcon.vue";
import rangeIcon from "@/assets/editor/applyRange.svg?url";

const props = defineProps<{ targets: StyleTargets; name?: string }>();
const emit = defineEmits<{ cancel: []; change: [scope: StyleScope] }>();
const scope = ref(props.targets.scope);
const rows = computed(() => ([
  { scope: "single", label: props.name + " だけ" },
  { scope: "selection", label: "選択中のキー" },
  { scope: "all", label: "すべてのキー" }
] as const).filter(row => props.targets[row.scope].length &&
  (row.scope !== "selection" || props.targets.selection.length > 1 || !props.targets.single.length || props.targets.scope === "selection") &&
  (row.scope !== "single" || props.targets.selection.length > 1 || props.targets.scope === "single")));
</script>

<template>
  <EditorDialog title="適用するキー" :icon="rangeIcon" :context="'全' + targets.all.length + '個 ・ マウスと飾りを除く'"
    @cancel="emit('cancel')">
    <div class="studio-group">
      <button v-for="row in rows" :key="row.scope" class="studio-button row" :aria-pressed="row.scope === scope"
        @click="scope = row.scope">
        <StudioIcon name="keyboard" />{{ row.label }}
        <small>{{ targets[row.scope].length }}個</small><StudioIcon :name="row.scope === scope ? 'check' : 'right'" />
      </button>
      <div class="hidden">非表示のキー（全体）<strong>{{ targets.hidden }}</strong></div>
      <div class="studio-info"><StudioIcon name="trying" />一覧で隠したキーも「すべて」に含みます。<br />マウスと飾りの画像は変更しません。</div>
    </div>
    <template #footer>
      <ElButton text @click="emit('cancel')">キャンセル</ElButton>
      <ElButton @click="emit('change', scope)">範囲を確認</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.hidden { display: flex; justify-content: space-between; padding: 8px 0; color: var(--muted); }
.hidden strong { color: var(--ink); }
.studio-group .row[aria-pressed=true] { background: var(--soft); border-color: var(--accent); }
</style>
