<script setup lang="ts">
/** 文字色の見本と詳細入力。複数選択では同じダイアログで変更範囲を示す。 */
import { computed, ref } from "vue";
import type { KeyboardKeyData } from "@shared/types";
import { hexColor } from "@/composables/edit/keySettings";
import { itemName } from "@/composables/edit/selection";
import palette from "@/assets/editor/colorEdit.svg?url";
import EditorDialog from "./EditorDialog.vue";
import ItemThumbnail from "./ItemThumbnail.vue";
import StudioIcon from "./StudioIcon.vue";

const props = defineProps<{ targets: KeyboardKeyData[]; compact?: boolean }>();
const emit = defineEmits<{ change: [value: string] }>();
const colors = ["#FFE8BB", "#FFFFFF", "#86E8FF", "#FFBDDC", "#FFB557", "#173556", "#2856D5", "#9655BC", "#CC4E67", "#238277"];
const draft = ref<string>();
const valid = computed(() => hexColor(draft.value ?? ""));
const original = computed(() => props.targets[0]?.text?.color ?? "");
const mixed = computed(() => props.targets.some(item => item.text?.color !== original.value));
const context = computed(() => props.targets.length > 1 ? props.targets.length + "個の文字色" : itemName(props.targets[0]));
const samples = computed(() => props.targets.slice(0, 4).map(item =>
  item.text && valid.value ? { ...item, text: { ...item.text, color: valid.value } } : item
));

/** 入力中の不完全なコードは保存しない。 */
const apply = () => {
  if (!valid.value) return;
  emit("change", valid.value);
  draft.value = undefined;
};
</script>

<template>
  <div class="color-field">
    <button class="studio-button color-entry" @click="draft = original">
      {{ targets.length > 1 ? context : "文字色" }}
      <span v-if="mixed">複数の色</span>
      <span v-else-if="compact">{{ original }}</span>
      <i :style="{ background: mixed ? undefined : original }" :class="{ mixed }" />
    </button>
    <div v-if="!compact" class="swatches">
      <button v-for="color in colors.slice(5)" :key="color" class="studio-button compact" :aria-label="'文字色 ' + color"
        :aria-pressed="!mixed && color === original.toUpperCase()" @click="emit('change', color)"><i :style="{ background: color }" /></button>
      <button class="studio-button compact" aria-label="文字色を選択" @click="draft = original"><StudioIcon name="colorEdit" /></button>
    </div>
  </div>
  <EditorDialog v-if="draft !== undefined" :icon="palette" :title="valid ? '文字色を選択' : 'カラーコードを修正'"
    :context="context" @cancel="draft = undefined">
    <div class="studio-group">
      <div class="studio-info samples"><ItemThumbnail v-for="sample in samples" :key="sample.id" :size="76" :item="sample" /></div>
      <div class="swatches">
        <button v-for="color in colors" :key="color" class="studio-button compact" :aria-label="'見本 ' + color"
          :aria-pressed="color === valid" @click="draft = color"><i :style="{ background: color }" /></button>
      </div>
      <div class="code">
        <label for="label-color">カラーコード</label>
        <ElColorPicker :model-value="valid ?? original" color-format="hex" aria-label="色を調整" @change="$event && (draft = $event)" />
        <label class="studio-field"><input id="label-color" v-model="draft" spellcheck="false" :aria-invalid="!valid"
          @keydown.enter="!$event.isComposing && apply()" /></label>
      </div>
      <small v-if="valid"># と6桁の16進数で指定します。</small>
      <div v-else class="studio-group">
        <p class="studio-error" role="alert">6桁の16進数を入力してください。例　#2856D5</p>
        <button class="studio-button row" @click="draft = original">直前の色に戻す<small>{{ original }}</small></button>
      </div>
    </div>
    <template #footer>
      <ElButton text @click="draft = undefined">キャンセル</ElButton>
      <ElButton type="primary" :disabled="!valid" @click="apply">決定</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.color-field { display: grid; gap: 4px; }
.studio-button.color-entry { width: 100%; gap: 12px; text-align: left; justify-content: flex-start; padding-inline: 4px; font-size: 14px; color: var(--muted); }
.color-entry span, .color-entry > i:only-child { margin-left: auto; }
i { display: block; width: 26px; height: 26px; border: 1px solid var(--line); border-radius: 6px; }
.mixed { background: linear-gradient(135deg, white 50%, #536a88 50%); }
.swatches { display: flex; gap: 4px; align-items: center; justify-content: space-between; }
.samples { justify-content: center; }
.code { display: grid; grid-template-columns: 1fr auto 46%; align-items: center; gap: 12px; }
small { text-align: center; color: var(--muted); }
</style>
