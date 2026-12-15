<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from "vue";
import { keyboardEventToInputCode } from "@/utils/key";
import type { KeyboardKeyData, KeyboardKeyImageState, KeyboardKeyTextData } from "@shared/types";
import KeyActivationCondition from "./KeyActivationCondition.vue";
import KeyboardAppearanceConfig from "./KeyboardAppearanceConfig.vue";
import ItemGeometry from "./ItemGeometry.vue";
import InspectorNumber from "./InspectorNumber.vue";
import InspectorColor from "./InspectorColor.vue";

/** 入力の割り当てと、キーに表示する文字を個別に編集する。 */
const { keyData, detail } = defineProps<{
  keyData: KeyboardKeyData;
  detail?: KeyboardKeyImageState;
}>();
const emit = defineEmits<{
  preview: [item: KeyboardKeyData];
  change: [keyData: KeyboardKeyData];
  openDetail: [state: KeyboardKeyImageState];
  openImageDialog: [state: KeyboardKeyImageState];
}>();
const recording = ref<number>();
const capture = useTemplateRef<HTMLButtonElement>("capture");
const systemFonts = ref<string[]>([]);
const fontLoadError = ref<string | null>(null);
const isFontLoading = ref(false);

/**
 * Fetch system font list from the main process and cache it locally.
 */
const loadSystemFonts = async () => {
  if (systemFonts.value.length > 0 || isFontLoading.value) return;

  isFontLoading.value = true;
  fontLoadError.value = null;

  try {
    const fonts = await window.kemosikaApi.listFonts();
    systemFonts.value = Array.isArray(fonts) ? fonts : [];
  } catch (error) {
    console.error("font:list failed", error);
    fontLoadError.value = "failed";
    systemFonts.value = [];
  } finally {
    isFontLoading.value = false;
  }
};
/** 入力が完了するまで空の割り当ては保存しない。 */
const startRecording = async (index: number): Promise<void> => {
  recording.value = index;
  await nextTick();
  capture.value?.focus();
};

/** 新規割り当てと、既存コードの置き換えを同じ操作で扱う。 */
const record = (event: KeyboardEvent): void => {
  const index = recording.value;
  if (index === undefined || event.repeat) return;
  const code = keyboardEventToInputCode(event);
  if (!code || keyData.codeMap.some((other, i) => i !== index && other === code)) return;
  const codeMap = [...keyData.codeMap];
  codeMap[index] = code;
  recording.value = undefined;
  emit("change", { ...keyData, codeMap });
};

/** 指定された入力だけを解除し、反応条件は維持する。 */
const remove = (index: number): void => {
  emit("change", { ...keyData, codeMap: keyData.codeMap.filter((_, i) => i !== index) });
};

/** フォントや修飾キーの既存設定を保持したまま文字を更新する。 */
const updateText = (patch: Partial<KeyboardKeyTextData>): void => {
  if (keyData.text) emit("change", { ...keyData, text: { ...keyData.text, ...patch } });
};

/** 旧形式と新形式が併存する場合は同じ表示文字を保持する。 */
const updateCharacter = (character: string): void => {
  updateText(keyData.text?.normalCharacter === undefined ? { character } : { character, normalCharacter: character });
};
</script>

<template>
  <template v-if="!detail">
    <ItemGeometry :item="keyData" @preview="emit('preview', { ...keyData, ...$event })" @change="emit('change', { ...keyData, ...$event })" />
    <section class="panel-section">
      <h3 class="panel-title">
        入力
        <button class="panel-action panel-end" type="button" aria-label="入力キーを追加" title="入力キーを追加"
          @click="startRecording(keyData.codeMap.length)">
          <img src="@/assets/inspector/plus.svg?url" alt="" />
        </button>
      </h3>
      <div class="panel-stack">
        <div class="chips">
          <template v-for="(code, index) in keyData.codeMap" :key="index">
            <span v-if="recording !== index" class="chip">
              <button type="button" class="panel-action" :aria-label="code + ' の割り当てを変更'"
                @click="startRecording(index)">{{ code || "未割り当て" }}</button>
              <button type="button" class="panel-action" :aria-label="code + ' の割り当てを解除'" @click="remove(index)">
                <img src="@/assets/inspector/x.svg?url" alt="" />
              </button>
            </span>
          </template>
          <button v-if="recording !== undefined" ref="capture" type="button" class="panel-action capture"
            @blur="recording = undefined" @keydown.stop.prevent="record">キーを押す…</button>
          <span v-else-if="!keyData.codeMap.length" class="panel-note">未割り当て</span>
        </div>
        <KeyActivationCondition v-if="keyData.codeMap.filter(Boolean).length > 1"
          :model-value="keyData.activationMode ?? 'any'"
          @update:model-value="emit('change', { ...keyData, activationMode: $event })" />
      </div>
    </section>
    <section v-if="keyData.text" class="panel-section">
      <h3 class="panel-title">
        <label for="key-text-visible">テキスト</label>
        <ElSwitch id="key-text-visible" class="panel-end" size="small" :model-value="keyData.text.isVisible"
          @update:model-value="updateText({ isVisible: Boolean($event) })" />
      </h3>
      <div v-if="keyData.text.isVisible" class="panel-stack">
        <ElInput id="key-text" aria-label="表示文字" placeholder="表示文字"
          :model-value="keyData.text.character ?? keyData.text.normalCharacter" @update:model-value="updateCharacter" />
        <div class="panel-pair font-row">
          <ElSelect id="key-text-font" filterable allow-create clearable default-first-option
            placeholder="フォント" aria-label="フォント" :loading="isFontLoading"
            :model-value="keyData.text.font" @visible-change="$event && loadSystemFonts()"
            @update:model-value="updateText({ font: $event ?? '' })">
            <ElOption v-for="font in systemFonts" :key="font" :label="font" :value="font" />
          </ElSelect>
          <InspectorNumber id="key-text-size" label="文字サイズ" suffix="px" :value="keyData.text.size"
            :min="10" :max="99" @change="updateText({ size: $event })" />
        </div>
        <p v-if="fontLoadError" class="panel-note" role="alert">一覧を取得できません。フォント名を入力してください。</p>
        <InspectorColor label="文字色" :value="keyData.text.color" @change="updateText({ color: $event })" />
        <div class="panel-pair">
          <InspectorNumber id="key-text-x" label="中央から横に移動" prefix="ΔX" :value="keyData.text.x ?? 0"
            :min="-4096" :max="4096" @change="updateText({ x: $event })" />
          <InspectorNumber id="key-text-y" label="中央から縦に移動" prefix="ΔY" :value="keyData.text.y ?? 0"
            :min="-4096" :max="4096" @change="updateText({ y: $event })" />
        </div>
      </div>
    </section>
  </template>
  <KeyboardAppearanceConfig :key-data="keyData" :detail="detail" @change="emit('change', $event)"
    @open-detail="emit('openDetail', $event)" @open-image-dialog="emit('openImageDialog', $event)" />
</template>

<style scoped lang="scss">
.chips, .chip { display: flex; align-items: center; }
.chips { flex-wrap: wrap; gap: 4px; }
.chip, .capture {
  height: 26px;
  padding: 0 4px;
  background: var(--panel-fill);
  border-radius: 5px;
}
.capture { color: var(--kmsk-accent); }
.inspector .font-row { grid-template-columns: minmax(0, 1fr) 92px; }
</style>
