<script setup lang="ts">
/** 選択に対する操作と範囲選択の案内を一つの入口にまとめる。 */
import { computed, ref } from "vue";
import type { LayoutItemData } from "@shared/types";
import { matchCode } from "@/utils/keyCodes";
import { movementKeys } from "@/composables/edit/selection";
import EditorDialog from "./EditorDialog.vue";
import StudioIcon from "./StudioIcon.vue";
import layers from "@/assets/editor/activeLayers.svg?url";

const props = defineProps<{ items: LayoutItemData[]; count: number; canPaste: boolean }>();
const emit = defineEmits<{
  command: [name: "duplicate" | "copy" | "paste" | "delete"];
  range: [ids: string[]];
  align: [];
  close: [];
}>();
const help = ref(!props.count);
const wasd = computed(() => movementKeys(props.items));
const pair = computed(() => {
  const space = props.items.filter(item => item.type === "key" && item.codeMap.length === 1 && matchCode(item.codeMap[0]) === "Space");
  const mouse = props.items.filter(item => item.type === "mouse");
  return space.length === 1 && mouse.length === 1 ? [space[0].id, mouse[0].id] : [];
});

/** 案内を選択メニューから開いた場合は元の階層へ戻す。 */
const back = () => {
  if (help.value && props.count) help.value = false;
  else emit("close");
};
</script>

<template>
  <EditorDialog :key="String(help)" :title="help ? '複数のレイヤーを選択' : '選択した項目'" :icon="layers"
    :context="count ? count + '個を選択中' : undefined" @cancel="back">
    <div v-if="help" class="studio-group">
      <div class="guide"><b>1個ずつ追加・解除</b>⌘ / Ctrl ＋ クリック</div>
      <div class="guide"><b>範囲を選択</b>Shift ＋ クリック</div>
      <button v-if="wasd.length" class="studio-button row" @click="emit('range', wasd)">
        <StudioIcon name="wasd" />WASD をまとめて選択<small>4個</small><StudioIcon name="right" />
      </button>
      <button v-if="pair.length" class="studio-button row" @click="emit('range', pair)">
        <StudioIcon name="mouse" />スペースとマウスを選択<small>2個</small><StudioIcon name="right" />
      </button>
      <div class="studio-info">一覧でドラッグすると挿入線の位置にまとめて移動します。選択した行どうしの順番は保ちます。</div>
    </div>
    <div v-else class="studio-group">
      <button class="studio-button row" @click="emit('command', 'duplicate')"><StudioIcon name="clone" />複製<small>選択した項目だけ</small><StudioIcon name="right" /></button>
      <button class="studio-button row" @click="emit('command', 'copy')"><StudioIcon name="clone" />コピー<small>⌘ / Ctrl ＋ C</small><StudioIcon name="right" /></button>
      <button class="studio-button row" :disabled="!canPaste" @click="emit('command', 'paste')"><StudioIcon name="paste" />貼り付け<small>⌘ / Ctrl ＋ V</small><StudioIcon name="right" /></button>
      <button v-if="count > 1" class="studio-button row" @click="emit('align')"><StudioIcon name="rowAlign" />整列と間隔<small>配置を調整</small><StudioIcon name="right" /></button>
      <button class="studio-button row" @click="help = true"><StudioIcon name="layers" />追加・範囲選択<small>一覧で選ぶ</small><StudioIcon name="right" /></button>
      <div class="studio-info">削除は「元に戻す」で取り消せます。</div>
    </div>
    <template #footer>
      <ElButton text @click="back">{{ help ? "閉じる" : "キャンセル" }}</ElButton>
      <ElButton v-if="!help" type="danger" @click="emit('command', 'delete')">選択した項目を削除</ElButton>
      <ElButton v-else-if="!count && canPaste" type="primary" @click="emit('command', 'paste')">貼り付け</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.guide { display: flex; justify-content: space-between; padding: 12px; }
</style>
