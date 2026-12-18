<script setup lang="ts">
/** 選択中の一列を外枠に沿って試し、確定したときだけ位置変更を親に渡す。 */
import { computed, ref, watch } from "vue";
import type { LayoutData, LayoutItemData } from "@shared/types";
import { alignmentLine, arrange, type Anchor, type Direction } from "@/composables/edit/alignment";
import { selectionBounds, itemName } from "@/composables/edit/selection";
import arrangeIcon from "@/assets/editor/arrange.svg?url";
import InspectorNumber from "../config/InspectorNumber.vue";
import EditorDialog from "./EditorDialog.vue";
import LayoutSample from "./LayoutSample.vue";

const props = defineProps<{ layout: LayoutData; selected: LayoutItemData[] }>();
defineEmits<{ apply: [axis: Direction, anchor: Anchor, gap: number]; cancel: [] }>();
const axis = ref<Direction>("x");
const anchor = ref<Anchor>("start");
const anchors = { start: ["左揃え", "上揃え"], center: ["中央", "中央"], end: ["右揃え", "下揃え"] };
const section = computed(() => axis.value === "x" ? "行" : "列");
const line = computed(() => alignmentLine(props.selected, axis.value));
const gap = ref(0);
watch(line, value => { gap.value = "targets" in value ? value.gap : 0; }, { immediate: true });
const placement = computed(() => arrange(line.value, axis.value, anchor.value, gap.value));
const sample = computed(() => {
  if (!placement.value) return;
  const positions = new Map(placement.value.map(entry => [entry.id, entry.value]));
  const keys = props.selected.filter(row => positions.has(row.id)).map(row => ({ ...row, [axis.value]: positions.get(row.id) }));
  const bounds = selectionBounds(keys);
  return {
    ...props.layout, name: "整列後", width: bounds.width, height: bounds.height,
    background: { image: "", color: "#f4f7fb" },
    keys: keys.map(row => ({ ...row, x: row.x - bounds.x, y: row.y - bounds.y }))
  };
});
const excluded = computed(() => {
  const selected = props.selected.filter(row => !placement.value?.some(entry => entry.id === row.id));
  return selected.length === 1 ? " " + itemName(selected[0]) + " " : selected.length + "個";
});
</script>

<template>
  <EditorDialog :icon="arrangeIcon" title="整列と間隔" :context="selected.length + '個を選択中'" @cancel="$emit('cancel')">
    <div class="studio-group">
      <div class="example">
        <LayoutSample v-if="sample" :layout="sample" :padding="24" />
        <span v-else role="alert">{{ line.reason ?? "位置が範囲を超えます。間隔を狭くしてください。" }}</span>
      </div>
      <div class="studio-switch" role="group" aria-label="方向">
        <button :aria-pressed="axis === 'x'" @click="axis = 'x'">横方向</button>
        <button :aria-pressed="axis === 'y'" @click="axis = 'y'">縦方向</button>
      </div>
      <div class="studio-switch" role="group" aria-label="整列の基準">
        <button v-for="(labels, value) in anchors" :key="value" :aria-pressed="anchor === value"
          @click="anchor = value">{{ labels[axis === "x" ? 0 : 1] }}</button>
      </div>
      <div v-if="!line.reason" class="interval">
        同じ{{ section }}の間隔
        <InspectorNumber :key="axis" :value="gap" :label="'同じ' + section + 'の間隔'" prefix="間隔" suffix="px"
          :min="0" :max="4096" :precision="3" @change="gap = $event" @preview="gap = $event" />
      </div>
      <div v-if="placement" class="explain">
        同じ{{ section }}の{{ placement.length }}個だけを整列します。<template v-if="placement.length < selected.length">別の{{ section }}の{{ excluded }}は移動しません。</template>
      </div>
    </div>
    <template #footer>
      <ElButton text @click="$emit('cancel')">キャンセル</ElButton>
      <ElButton type="primary" :disabled="!placement" @click="$emit('apply', axis, anchor, gap)">適用</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.example { display: grid; place-items: center; height: 116px; border-radius: 12px; background: var(--paper); color: var(--muted); }
.example span { padding: 0 24px; text-align: center; }
.interval {
  display: grid; grid-template-columns: 1fr 164px; align-items: center; color: var(--muted);
  :deep(.el-input__wrapper) { border-radius: 8px; height: 40px; }
  :deep(.el-input__inner) { font: 650 15px system-ui; font-variant-numeric: tabular-nums; text-align: right; }
}
.studio-group .studio-switch button { min-height: 36px; }
.explain { text-align: center; color: var(--muted); }
</style>
