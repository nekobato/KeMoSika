<script setup lang="ts">
/** 配置の数値操作と、全欄を一度に確定・取消する詳細。 */
import { ref } from "vue";
import { geometryOf, itemName, type Geometry } from "@/composables/edit/selection";
import type { LayoutItemData } from "@shared/types";
import { position } from "@/composables/edit/geometry";
import move from "@/assets/editor/position.svg?url";
import EditorDialog from "./EditorDialog.vue";
import GeometryFields from "./GeometryFields.vue";
import StudioIcon from "./StudioIcon.vue";

const props = defineProps<{ item: LayoutItemData }>();
const emit = defineEmits<{ change: [patch: Partial<Geometry>]; preview: [patch: Partial<Geometry>] }>();
const initial = geometryOf(props.item);
const draft = ref<Geometry>();

/** 変更した項目だけを現在の下書きに反映する。 */
const edit = (patch: Partial<Geometry>) => {
  if (draft.value) Object.assign(draft.value, patch);
};

/** フォーカス中の数値変更も含め、全部を1回で確定する。 */
const apply = () => {
  if (draft.value) emit("change", draft.value);
  draft.value = undefined;
};
</script>

<template>
  <div class="studio-group">
    <GeometryFields :value="item" @preview="emit('preview', $event)" @change="emit('change', $event)">
      <button class="studio-button framed" @click="draft = geometryOf(item)">配置の詳細</button>
    </GeometryFields>
    <div class="nudge">
      <span>上下に移動</span>
      <button class="studio-button compact" aria-label="上に8 px移動" @click="emit('change', { y: position(item.y - 8) })"><StudioIcon name="minus" /></button>
      8 px
      <button class="studio-button compact" aria-label="下に8 px移動" @click="emit('change', { y: position(item.y + 8) })"><StudioIcon name="plus" /></button>
    </div>
    <button v-if="initial.x !== item.x || initial.y !== item.y" class="studio-button framed"
      @click="emit('change', { x: initial.x, y: initial.y })">位置を戻す</button>
    <small>数値は出力時のピクセルで指定します。</small>
  </div>
  <EditorDialog v-if="draft" :icon="move" title="配置と回転" :context="itemName(item)" @cancel="draft = undefined">
    <div class="studio-group">
      <GeometryFields :value="draft" @preview="edit" @change="edit" />
      <div class="studio-info">ラベルを左右にドラッグして微調整できます。Esc で取り消します。</div>
    </div>
    <template #footer>
      <ElButton text @click="draft = undefined">キャンセル</ElButton>
      <ElButton type="primary" @click="apply">決定</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.nudge { display: flex; gap: 8px; align-items: center; }
.nudge span { color: var(--muted); margin-right: auto; }
small { color: var(--muted); font-size: 13px; }
</style>
