<script setup lang="ts">
/** 物理キーをひと組だけ記録し、左右指定と反応条件を確認後に渡す。 */
import type { LayoutItemData } from "@shared/types";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { bindCodes, codeLabel, consumeRecordingEvent, pressCode, releaseCode, variants, type Binding, type Capture } from "@/composables/edit/keySettings";
import captureIcon from "@/assets/editor/captureKey.svg?url";
import addIcon from "@/assets/editor/recordAdd.svg?url";
import RecordBar from "./RecordBar.vue";
import EditorDialog from "./EditorDialog.vue";
import StudioIcon from "./StudioIcon.vue";

const props = defineProps<{ binding: Binding; index: number; context?: string; adding?: boolean; items?: LayoutItemData[] }>();
const emit = defineEmits<{
  cancel: []; apply: [binding: Binding]; manual: [];
  create: [binding: Binding, label: string]; preview: [codes: string[]];
}>();
const name = ref("");
const capture = ref<Capture>({ held: [], codes: [] });
const step = ref<"capture" | "review" | "sides" | "duplicate" | "paused">("capture");
const sideTarget = ref(0);
const draft = ref<Binding>({ codeMap: [] });
const message = ref("");
const title = computed(() => ({
  capture: props.adding ? "押して追加" : "入力を記録", review: "入力と表示名", sides: "左右の入力を区別",
  duplicate: "同じ入力が登録されています", paused: "記録を一時停止しました"
})[step.value]);
const recorded = computed(() => capture.value.codes.map(codeLabel).join(" ＋ "));

watch(() => step.value === "review" ? draft.value.codeMap : step.value === "capture" ? capture.value.codes : [],
  codes => { if (props.adding) emit("preview", codes); });

/** 記録した側を指定し直す。入力済みの表示名を保持する。 */
const sides = (index: number) => {
  sideTarget.value = index;
  step.value = "sides";
};

/** 確認時に重複を検出する。元の配列を変更しない。 */
const review = () => {
  const result = bindCodes(props.binding, props.index, capture.value.codes);
  if (result) {
    draft.value = result;
    name.value = recorded.value;
  }
  step.value = result ? "review" : "duplicate";
};

/** キーのリピートやアプリ内ショートカットを割り当てに混ぜない。 */
const down = (event: KeyboardEvent) => {
  if (step.value !== "capture") return;
  consumeRecordingEvent(event);
  const next = pressCode(capture.value, event);
  if (next === capture.value && !event.repeat) message.value = "記録できない入力です。別のキーを押してください。";
  else message.value = "";
  capture.value = next;
};

/** 全キーを離すまで待つ。最後のキーの既定動作は実行させない。 */
const up = (event: KeyboardEvent) => {
  if (step.value !== "capture") return;
  consumeRecordingEvent(event);
  capture.value = releaseCode(capture.value, event.code, event.metaKey);
  if (capture.value.codes.length && !capture.value.held.length) review();
};

/** フォーカス復帰時に勝手に記録を再開しない。 */
const pause = () => {
  if (step.value === "capture") step.value = "paused";
};

/** 元の入力を維持したまま押下状態を空にする。 */
const restart = () => {
  step.value = "capture";
  capture.value = { held: [], codes: [] };
  message.value = "";
};

/** 変更した修飾キーだけを再検証する。 */
const choose = (code: string) => {
  const codes = [...draft.value.codeMap];
  codes[sideTarget.value] = code;
  if (new Set(codes).size !== codes.length) {
    message.value = "同じ入力が登録されています。別の側を選んでください。";
    return;
  }
  draft.value.codeMap = codes;
  message.value = "";
  step.value = "review";
};

onMounted(() => {
  window.addEventListener("keydown", down, true);
  window.addEventListener("keyup", up, true);
  window.addEventListener("blur", pause);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", down, true);
  window.removeEventListener("keyup", up, true);
  window.removeEventListener("blur", pause);
});
</script>

<template>
  <RecordBar v-if="adding && step === 'review'" v-model:name="name" v-model:mode="draft.activationMode" :binding="draft" :items="items ?? []"
    @cancel="emit('cancel')" @restart="restart" @sides="sides" @create="emit('create', draft, name.trim())" />
  <EditorDialog v-else :icon="adding ? addIcon : captureIcon" :title="title" :context="context" @cancel="emit('cancel')">
    <div class="studio-group">
      <template v-if="step === 'capture'">
        <div class="capture" role="status"><StudioIcon name="capturing" />
          <strong>{{ recorded || "キーを押してください" }}</strong>同時に押すと、1つの組み合わせになります。
        </div>
        <template v-if="adding">
          <div class="studio-info"><StudioIcon name="keyboard" /><b>Shift ＋ Space</b> などの同時押しを1個にまとめられます。</div>
          <div class="hint">入力を検出してから、表示名を付けて追加します。</div>
        </template>
        <template v-else>
          <div class="studio-info"><StudioIcon name="swap" />修飾キーの左右は、記録したあとで指定できます。</div>
          <div class="studio-info"><StudioIcon name="captureKey" />記録中は編集ショートカットを停止します。<br />キャンセルすると元の割り当てに戻ります。</div>
        </template>
      </template>
      <template v-else-if="step === 'review'">
        <b>入力キー</b>
        <template v-for="(code, i) in draft.codeMap" :key="i">
          <button v-if="variants(code).length" class="studio-button row" @click="sides(i)">
            <StudioIcon name="swap" />{{ codeLabel(code) }}<small>左・右・共通</small><StudioIcon name="right" />
          </button>
          <div v-else class="studio-info">{{ codeLabel(code) }}</div>
        </template>
        <div v-if="draft.codeMap.length > 1" class="studio-switch">
          <button :aria-pressed="draft.activationMode !== 'all'" @click="draft.activationMode = 'any'">いずれか</button>
          <button :aria-pressed="draft.activationMode === 'all'" @click="draft.activationMode = 'all'">すべて同時</button>
        </div>
        <button class="studio-button" @click="restart">記録し直す</button>
      </template>
      <template v-else-if="step === 'sides'">
        <button v-for="(code, i) in variants(draft.codeMap[sideTarget])" :key="code"
          class="studio-button row" :aria-pressed="draft.codeMap[sideTarget] === code" @click="choose(code)">
          {{ codeLabel(code) }}{{ i === 2 ? "（左右共通）" : "" }}<small>{{ i === 2 ? "左右どちらでも反応" : "この側だけに反応" }}</small>
        </button>
        <div class="studio-info">従来の共通指定はそのまま使えます。</div>
      </template>
      <div v-else-if="step === 'duplicate'" role="alert" class="studio-info">{{ recorded }} は登録済みです。別のキーを押すか、元の割り当てに戻してください。</div>
      <div v-else role="status" class="studio-info">ウィンドウが非アクティブになりました。記録し直すと入力を受け付けます。</div>
      <div v-if="message" role="alert" class="studio-error">{{ message }}</div>
    </div>
    <template #footer>
      <ElButton text @click="emit('cancel')">キャンセル</ElButton>
      <ElButton v-if="adding && step === 'capture' && !recorded" @click="emit('manual')">手動でキーを追加</ElButton>
      <ElButton v-else-if="step === 'capture'" :disabled="!recorded" @click="review">{{ adding ? "記録を確認" : "割り当てを確認" }}</ElButton>
      <ElButton v-else-if="step === 'review'" type="primary" @click="emit('apply', draft)">決定</ElButton>
      <ElButton v-else-if="step === 'sides'" @click="message = ''; step = 'review'">記録に戻る</ElButton>
      <ElButton v-else type="primary" @click="restart">記録し直す</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.hint { text-align: center; color: var(--muted); }
.capture { display: grid; justify-items: center; gap: 8px; padding: 20px; border-radius: 12px; background: var(--soft); color: var(--muted); }
strong { font-size: 20px; color: var(--ink); overflow-wrap: anywhere; }
</style>
