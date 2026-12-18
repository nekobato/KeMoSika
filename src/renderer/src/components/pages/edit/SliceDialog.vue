<script setup lang="ts">
/** 元の画像の px で四隅の固定範囲を決め、細いキーと横長のキーを比較する。 */
import { ref } from "vue";
import type { KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import SliceGuides from "./SliceGuides.vue";
import { clampNineSliceInsets, initialInsets, insetLimit, type ImageDimensions } from "@shared/keyAppearance";
import { itemName } from "@/composables/edit/selection";
import { imageTitles } from "@/composables/edit/imageRequest";
import grid from "@/assets/editor/grid.svg?url";
import InspectorNumber from "../config/InspectorNumber.vue";
import EditorDialog from "./EditorDialog.vue";
import KeyboardButton from "@/components/KeyboardButton.vue";

const props = defineProps<{ item: KeyboardKeyData; state: KeyboardKeyImageState; imageId: string }>();
const emit = defineEmits<{ cancel: []; change: [value?: NineSliceInsets] }>();
const initial = props.item.appearance?.nineSlice?.[props.state];
const enabled = ref(Boolean(initial));
const dimensions = ref<ImageDimensions>();
const edges = ref<NineSliceInsets>();
const error = ref(false);
const fields = [["top", "上"], ["right", "右"], ["bottom", "下"], ["left", "左"]] as const;
/** 元画像の寸法に合わせて有効な初期値を設定する。 */
const load = (size: ImageDimensions) => {
  dimensions.value = size;
  edges.value = initial ? clampNineSliceInsets(initial, size) : initialInsets(size);
};

/** 1辺が増えても、向かい側の値は維持する。 */
const adjust = (edge: keyof NineSliceInsets, value: number) => {
  if (edges.value && dimensions.value) edges.value[edge] = Math.max(0, Math.min(Math.round(value), insetLimit(dimensions.value, edges.value, edge)));
};

/** 実際のキー描画で縦横比を比較する。元のキー設定は書き換えない。 */
const sample = (width: number): KeyboardKeyData => ({
  ...props.item, width, height: 64, rotation: 0, x: 0, y: 0,
  appearance: { type: "image", nineSlice: { [props.state]: enabled.value ? edges.value : undefined } }
});

/** 現行の初期値に戻す。 */
const reset = () => {
  if (dimensions.value) edges.value = initialInsets(dimensions.value);
  enabled.value = true;
};
</script>

<template>
  <EditorDialog :icon="grid" title="伸ばす範囲を調整" :context="itemName(item) + '  /  ' + imageTitles[state]" @cancel="emit('cancel')">
    <div class="studio-group">
      <div v-if="error" class="studio-error" role="alert">画像を開けません。画像を選び直してください。</div>
      <template v-else>
        <div class="toggle">
          <ElSwitch v-model="enabled" active-text="四隅を保つ" aria-label="四隅を保つ" />
          <small v-if="dimensions">{{ dimensions.width }} × {{ dimensions.height }} px</small>
        </div>
        <div class="samples">
          <SliceGuides :image-id="imageId" :enabled="enabled" :edges="edges" @ready="load" @error="error = true" @adjust="adjust" />
          <div class="result" inert>
            <div v-for="size in [64, 200]" :key="size" :style="{ width: size + 'px' }">
              <KeyboardButton :key-data="sample(size)" :is-down="state === 'keyActive'" />
            </div>
          </div>
        </div>
        <div v-if="enabled && dimensions && edges" class="fields">
          <InspectorNumber v-for="[name, label] in fields" :key="name" :label="label + '辺'" :prefix="label" suffix="px"
            :min="0" :max="insetLimit(dimensions, edges, name)" :precision="0" :value="edges[name]"
            @change="adjust(name, $event)" @preview="adjust(name, $event)" />
        </div>
        <small>{{ enabled ? "元画像の px で設定します。中央は縦横ともに 1 px 以上残します。" : "四隅も含めて画像全体を伸縮します。" }}</small>
      </template>
    </div>
    <template #footer>
      <ElButton text :disabled="!dimensions" @click="reset">自動に戻す</ElButton>
      <ElButton class="cancel" @click="emit('cancel')">キャンセル</ElButton>
      <ElButton type="primary" :disabled="!dimensions || error" @click="emit('change', enabled ? edges : undefined)">決定</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.toggle { display: flex; align-items: center; justify-content: space-between; }
.samples { display: grid; grid-template-columns: 1fr 1fr; place-items: center; min-height: 204px; border-radius: 12px; background: var(--paper); }
.result { display: grid; justify-items: center; gap: 12px; }
.result > div { position: relative; height: 64px; }
.fields {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px;
  :deep(.el-input__wrapper) { height: 40px; }
  :deep(.el-input__inner) { text-align: right; }
}
small { text-align: center; color: var(--muted); font-size: 14px; }
.editor-dialog .el-button.cancel { margin-left: auto; }
</style>
