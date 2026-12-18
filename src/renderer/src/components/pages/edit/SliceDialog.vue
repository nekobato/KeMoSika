<script setup lang="ts">
/** 元の画像の px で四隅の固定範囲を決め、細いキーと横長のキーを比較する。 */
import { computed, ref } from "vue";
import type { KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import { getStoredImageSource } from "@shared/imageAssets";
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
const frame = computed(() => {
  if (!dimensions.value || !edges.value) return {};
  const { width, height } = dimensions.value;
  const zoom = 156 / Math.max(width, height);
  return {
    width: width * zoom + "px", height: height * zoom + "px",
    "--top": edges.value.top / height * 100 + "%", "--bottom": edges.value.bottom / height * 100 + "%",
    "--left": edges.value.left / width * 100 + "%", "--right": edges.value.right / width * 100 + "%"
  };
});

/** 反映前の上限を画像本来の寸法だけから計算する。 */
const load = (event: Event) => {
  const { naturalWidth: width, naturalHeight: height } = event.target as HTMLImageElement;
  if (!width || !height) { error.value = true; return; }
  dimensions.value = { width, height };
  edges.value = initial ? clampNineSliceInsets(initial, dimensions.value) : initialInsets(dimensions.value);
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
          <div class="source" :style="frame">
            <img :src="getStoredImageSource(imageId)" alt="元の画像" draggable="false" @load="load" @error="error = true" />
            <template v-if="enabled && dimensions">
              <i v-for="[side] in fields" :key="side" :class="side" />
            </template>
          </div>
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
.samples { display: grid; grid-template-columns: 1fr 1fr; place-items: center; height: 192px; border-radius: 12px; background: var(--paper); }
.source {
  position: relative; width: 156px; height: 156px;
  background: repeating-conic-gradient(#e7edf6 0 25%, white 0 50%) 0/16px 16px;
  img { width: 100%; height: 100%; pointer-events: none; }
  i { position: absolute; background: var(--accent); box-shadow: 0 0 1px white; }
  .top, .bottom { left: -8px; right: -8px; height: 1px; }
  .left, .right { top: -8px; bottom: -8px; width: 1px; }
  .top { top: var(--top); } .bottom { bottom: var(--bottom); }
  .left { left: var(--left); } .right { right: var(--right); }
}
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
