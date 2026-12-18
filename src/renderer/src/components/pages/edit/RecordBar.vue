<script setup lang="ts">
/** 新規キーの割り当て、名前、見本を同じ場所で確認してから1個だけ追加する。 */
import type { LayoutItemData } from "@shared/types";
import { computed, onMounted, ref } from "vue";
import { codeLabel, variants, type Binding } from "@/composables/edit/keySettings";
import { matchingCap, namedKey } from "@/composables/edit/parts";
import { createKey } from "@/composables/edit/useEditLayout";
import ItemThumbnail from "./ItemThumbnail.vue";
import StudioIcon from "./StudioIcon.vue";

const props = defineProps<{ binding: Binding; items: LayoutItemData[] }>();
const emit = defineEmits<{ cancel: []; restart: []; sides: [index: number]; create: [] }>();
const name = defineModel<string>("name", { required: true });
const mode = defineModel<"any" | "all">("mode");
const field = ref<HTMLInputElement>();
const base = createKey({ x: 0, y: 0 });
const example = computed(() => matchingCap(namedKey(base, { x: 0, y: 0 }, props.binding, name.value.trim()), props.items).key);

/** 変換候補を確定した Enter で追加しない。 */
const submit = (event: KeyboardEvent) => {
  if (!event.isComposing && event.keyCode !== 229 && name.value.trim()) emit("create");
};
onMounted(() => {
  field.value?.focus();
  field.value?.select();
});
</script>

<template>
  <div class="record-bar" @keydown.esc.stop="emit('cancel')">
    <div class="record-heading">
      <button class="studio-button compact" aria-label="記録をキャンセル" @click="emit('cancel')"><StudioIcon class="back" name="right" /></button>
      <StudioIcon name="keyboard" /><b>押して追加</b>
      <button class="studio-button" @click="emit('restart')"><StudioIcon name="retry" />やり直す</button>
    </div>
    <div class="record-body">
      <div class="column">
        <b>押したキー</b>
        <div class="combination">
          <div class="codes">
            <template v-for="(code, index) in binding.codeMap" :key="index">
              <span v-if="index">{{ mode === 'all' ? '＋' : '／' }}</span>
              <button v-if="variants(code).length" class="record-key" :title="codeLabel(code) + ' の左右を変更'"
                @click="emit('sides', index)">{{ codeLabel(code) }}</button>
              <span v-else class="record-key">{{ codeLabel(code) }}</span>
            </template>
          </div>
          <select v-if="binding.codeMap.length > 1" v-model="mode" aria-label="反応条件">
            <option value="all">同時押し</option><option value="any">いずれか</option>
          </select>
        </div>
      </div>
      <label class="column"><b>表示名</b>
        <div class="sample">
          <input ref="field" v-model="name" aria-label="表示名" maxlength="10000" placeholder="表示名を入力" @keydown.enter="submit" />
          <ItemThumbnail :item="example" :size="Math.round(example.width * 0.65)" />
        </div>
      </label>
      <button class="studio-button primary" :disabled="!name.trim()" @click="emit('create')">1個追加</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.record-heading, .record-body, .codes, .sample, .combination { display: flex; align-items: center; gap: 12px; }
.record-heading {
  padding: 8px 16px; height: 56px; border-bottom: 1px solid var(--line); font-size: 18px;
  .back { transform: rotate(180deg); }
  button:last-child { margin-left: auto; }
}
.record-body {
  height: 148px; padding: 16px 28px; gap: 24px;
  .column { flex: 1; min-width: 0; display: grid; gap: 12px; }
  .column:first-child { border-right: 1px solid var(--line); padding-right: 24px; }
  input, select {
    font: inherit; color: var(--ink); background: white; border: 1px solid var(--edge);
    height: 48px; padding: 0 12px; border-radius: 8px;
    &:focus-visible { outline: 2px solid var(--accent); }
  }
  input { flex: 1; min-width: 0; }
  select { cursor: pointer; height: 40px; }
  .sample, .combination { height: 56px; min-width: 0; }
  .sample { overflow: hidden; }
  .codes { overflow: auto; gap: 8px; min-width: 0; }
  .record-key {
    display: grid; place-items: center; border: 2px solid #506b87; border-radius: 8px; padding: 0 16px 4px;
    height: 52px; font: 650 18px system-ui; color: var(--ink); white-space: nowrap;
    background: linear-gradient(#d9e8f5, #edf5ff); box-shadow: inset 0 -6px #afc9e4, inset 0 0 0 3px white;
  }
  button.record-key { cursor: pointer; &:hover { color: var(--accent); border-color: currentColor; } }
  .primary { height: 52px; min-width: 124px; }
}
@media (max-width: 1120px) {
  .record-body {
    padding-inline: 20px; gap: 16px;
    .column:first-child { padding-right: 16px; }
    .record-key { padding-inline: 12px; font-size: 16px; }
    .primary { min-width: 100px; }
  }
}
</style>
