<script setup lang="ts">
/** 入力と表示名を独立して変更する。ラベル下書きは描画だけに使う。 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import type { KeyboardKeyData } from "@shared/types";
import { codeLabel, renameText, type Binding } from "@/composables/edit/keySettings";
import { assignment, itemName } from "@/composables/edit/selection";
import captureIcon from "@/assets/editor/captureKey.svg?url";
import EditorDialog from "./EditorDialog.vue";
import InputRecorder from "./InputRecorder.vue";
import StudioIcon from "./StudioIcon.vue";

const props = defineProps<{ item: KeyboardKeyData }>();
const emit = defineEmits<{
  change: [item: KeyboardKeyData, message?: string];
  label: [draft?: KeyboardKeyData];
}>();
const name = computed(() => props.item.text?.character ?? props.item.text?.normalCharacter ?? "");
const editing = ref<string>();
const input = ref<HTMLInputElement>();
const index = ref<number>();
const removing = ref(false);

/** 文字列を選択して一度の入力で置き換えられるようにする。 */
const editName = async () => {
  editing.value = name.value;
  await nextTick();
  input.value?.select();
};

/** 現在の文字設定を保持してプレビューを生成する。 */
const named = (value: string): KeyboardKeyData => ({
  ...props.item, text: props.item.text && renameText(props.item.text, value)
});
watch(editing, value => emit("label", value === undefined ? undefined : named(value)));
onBeforeUnmount(() => emit("label"));

/** IME 確定ではラベルを確定しない。空文字も明示的な編集として扱う。 */
const confirm = (event?: KeyboardEvent) => {
  if (event?.isComposing || editing.value === undefined) return;
  if (editing.value !== name.value) {
    emit("change", named(editing.value), editing.value ? "表示名を「" + editing.value + "」に変更しました" : "表示名を消しました");
  }
  editing.value = undefined;
};

/** 最後の解除だけ未割り当てになることを案内する。 */
const remove = (i: number) => {
  const codeMap = props.item.codeMap.filter((_, j) => j !== i);
  if (!codeMap.some(Boolean)) removing.value = true;
  else emit("change", { ...props.item, codeMap });
};

/** 入力欄と反応条件だけを更新する。 */
const assign = (value: Binding) => {
  emit("change", { ...props.item, ...value });
  index.value = undefined;
  removing.value = false;
};
</script>

<template>
  <div v-if="editing !== undefined" class="studio-group" @keydown.stop>
    <div class="entry"><label for="display-label">表示名</label><small>入力は {{ assignment(item) }} のまま</small></div>
    <label class="studio-field">
      <input id="display-label" ref="input" v-model="editing" aria-label="表示名"
        @keydown.enter="confirm" @keydown.esc="!$event.isComposing && (editing = undefined)" />
    </label>
    <small>キャンバスで仕上がりを確認できます。</small>
    <div class="studio-split">
      <button class="studio-button framed" @click="editing = undefined">キャンセル</button>
      <button class="studio-button primary" @click="confirm()">決定</button>
    </div>
  </div>
  <template v-else>
    <div v-if="item.text" class="entry">
      <span>表示名</span>
      <button class="studio-button framed name" aria-label="表示名を変更" :title="name" @click="editName">
        <span>{{ name || "文字なし" }}</span>
      </button>
    </div>
    <div class="entry inputs">
      <span>入力キー</span>
      <div class="codes">
        <span v-for="(code, i) in item.codeMap" :key="i" class="chip">
          <button class="studio-button code" :aria-label="codeLabel(code) + ' の割り当てを変更'" @click="index = i">
            {{ codeLabel(code) }}<StudioIcon name="resetInput" />
          </button>
          <button class="studio-button compact" :aria-label="codeLabel(code) + ' の割り当てを解除'" @click="remove(i)">
            <StudioIcon name="close" />
          </button>
        </span>
        <button v-if="!item.codeMap.length" class="studio-button" @click="index = 0">未割り当て</button>
      </div>
      <button class="studio-button compact" aria-label="入力キーを追加" @click="index = item.codeMap.length">
        <StudioIcon name="plus" />
      </button>
    </div>
    <template v-if="item.codeMap.filter(Boolean).length > 1">
      <span>反応条件</span>
      <div class="studio-switch">
        <button :aria-pressed="item.activationMode !== 'all'" @click="assign({ codeMap: item.codeMap, activationMode: 'any' })">いずれか</button>
        <button :aria-pressed="item.activationMode === 'all'" @click="assign({ codeMap: item.codeMap, activationMode: 'all' })">すべて同時</button>
      </div>
    </template>
    <small v-else>＋ で別のキーを追加できます。</small>
    <slot />
  </template>
  <InputRecorder v-if="index !== undefined" :binding="item" :index="index" :context="itemName(item)" @cancel="index = undefined" @apply="assign" />
  <EditorDialog v-if="removing" title="未割り当て" :icon="captureIcon" :context="itemName(item)" @cancel="removing = false">
    <div class="studio-group">
      <p>表示名や配置は残ります。キーを割り当てるまで反応しません。</p>
      <button class="studio-button row" @click="removing = false; index = 0">キーを割り当てる<small>新たに記録</small><StudioIcon name="right" /></button>
    </div>
    <template #footer>
      <ElButton text @click="removing = false">キャンセル</ElButton>
      <ElButton type="primary" @click="assign({ codeMap: [] })">解除する</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.entry { display: flex; gap: 8px; align-items: center; justify-content: space-between; min-width: 0; }
.entry > span, .entry > label { flex: none; color: var(--muted); }
.name { width: 64%; justify-content: start; padding: 0 12px; }
.name span { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.inputs { align-items: flex-start; }
.inputs > span { line-height: 40px; }
.codes { display: grid; min-width: 0; gap: 8px; }
.chip { display: flex; border-radius: 8px; align-items: center; justify-content: space-between; background: var(--paper); }
.studio-button.code { padding: 0 8px; white-space: normal; flex-shrink: 1; overflow-wrap: anywhere; }
small { color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
</style>
