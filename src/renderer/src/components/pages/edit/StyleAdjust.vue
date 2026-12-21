<script setup lang="ts">
/** 作成中の通常・押下の四辺をまとめて調整する。決定まで親の設定は変更しない。 */
import { computed, ref } from "vue";
import { styleInsets, type KeyStyle } from "@shared/keyStyles";
import type { KeyboardKeyAppearance, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import { initialInsets, insetLimit, type ImageDimensions } from "@shared/keyAppearance";
import EditorDialog from "./EditorDialog.vue";
import InspectorNumber from "../config/InspectorNumber.vue";
import SliceGuides from "./SliceGuides.vue";
import StyleSample from "./StyleSample.vue";

const props = defineProps<{ styleData: KeyStyle; pressed: boolean; inheritPressed: boolean }>();
type Edges = NonNullable<KeyboardKeyAppearance["nineSlice"]>;
const emit = defineEmits<{ cancel: []; change: [result: Edges] }>();
const states = [["keyDefault", "通常"], ["keyActive", "押したとき"]] as const;
const fields = [["top", "上"], ["right", "右"], ["bottom", "下"], ["left", "左"]] as const;
const state = ref<KeyboardKeyImageState>(props.pressed ? "keyActive" : "keyDefault");
const error = ref(false);
const numeric = ref(false);
const sizes = ref<Partial<Record<KeyboardKeyImageState, ImageDimensions>>>({});
const draft = ref<Edges>({ ...props.styleData.appearance.nineSlice });
if (props.inheritPressed) draft.value.keyActive = undefined;
const preview = computed(() => styleInsets(draft.value, props.inheritPressed));
const slot = computed(() => props.styleData.images[state.value] ? state.value : "keyDefault");
const edges = computed(() => preview.value[slot.value]);
const dimensions = computed(() => sizes.value[slot.value]);
const sample = computed<KeyStyle>(() => ({
  ...props.styleData, appearance: { type: "image", nineSlice: preview.value }
}));

/** 同じ画像を引き継ぐ場合は通常側の値だけを調整する。 */
const ready = (size: ImageDimensions) => {
  sizes.value[slot.value] = size;
  if (!edges.value) draft.value[slot.value] = initialInsets(size);
};

/** 単一の辺だけを整数にし、キャンセル可能なコピーに反映する。 */
const change = (name: keyof NineSliceInsets, value: number) => {
  if (!dimensions.value || !edges.value) return;
  const limit = insetLimit(dimensions.value, edges.value, name);
  draft.value[slot.value] = { ...edges.value, [name]: Math.min(limit, Math.max(0, Math.round(value))) };
};

/** 表示している画像だけを初期値にする。 */
const reset = () => {
  if (dimensions.value) draft.value[slot.value] = initialInsets(dimensions.value);
};
</script>

<template>
  <EditorDialog title="伸ばす範囲を調整" :width="920" @cancel="emit('cancel')">
    <template #tools><ElButton :disabled="!dimensions" @click="reset">自動に戻す</ElButton></template>
    <div v-if="error" class="studio-error" role="alert">画像を開けません。作成画面に戻って画像を選び直してください。</div>
    <div v-else class="studio-split">
      <div class="box">
        <header>元の画像<small v-if="dimensions">{{ dimensions.width }} × {{ dimensions.height }} px</small></header>
        <SliceGuides :key="slot" large :image-id="styleData.images[slot]" :edges="edges" enabled
          @ready="ready" @adjust="change" @error="error = true" />
      </div>
      <div class="box">
        <header>仕上がり
          <div class="studio-switch">
            <button v-for="[key,title] in states" :key="key" :aria-pressed="state === key" @click="state = key">{{ title }}</button>
          </div>
        </header>
        <StyleSample :style-data="sample" column :pressed="state === 'keyActive'" />
      </div>
    </div>
    <template #footer>
      <ElButton text @click="emit('cancel')">キャンセル</ElButton>
      <button class="studio-button" :aria-expanded="numeric" :disabled="!edges" @click="numeric = !numeric">数値で調整</button>
      <div v-if="numeric && dimensions && edges" class="fields">
        <InspectorNumber v-for="[name,title] in fields" :key="name" :label="title + '辺'" :prefix="title"
          :value="edges[name]" :max="insetLimit(dimensions,edges,name)" :min="0" :precision="0"
          @preview="change(name,$event)" @change="change(name,$event)" />
      </div>
      <ElButton type="primary" class="apply" :disabled="!dimensions || error" @click="emit('change',draft)">決定</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.box { border: 1px solid var(--line); border-radius: 12px; background: var(--paper); overflow: hidden; }
header { padding: 8px 16px; min-height: 56px; display: flex; justify-content: space-between; align-items: center; font-size: 16px; font-weight: 700; }
small { color: var(--muted); font-weight: 500; }
.studio-switch button { min-width: 84px; font-size: 14px; }
.column { background: radial-gradient(#d5e1f3 1px, transparent 1px) center / 20px 20px; }
.fields { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 8px; min-width: 0; }
.editor-dialog .el-button.apply { margin-left: auto; }
</style>
