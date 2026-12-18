<script setup lang="ts">
/** 保存する背景と編集画面だけに適用する背景を別々に操作する。 */
import { computed, ref } from "vue";
import type { LayoutData } from "@shared/types";
import { assetName } from "@/composables/edit/imageRequest";
import { useStore } from "@/store";
import type { WorkSurface } from "@/composables/edit/viewport";
import InspectorColor from "@/components/pages/config/InspectorColor.vue";
import StudioIcon from "./StudioIcon.vue";
import LayoutSample from "./LayoutSample.vue";
import EditorDialog from "./EditorDialog.vue";
import copy from "@/assets/editor/copy.svg?url";
import background from "@/assets/editor/activeBackground.svg?url";

const props = defineProps<{ layout: LayoutData; surface: WorkSurface }>();
const emit = defineEmits<{ "update:surface": [value: WorkSurface]; chooseImage: [] }>();
const surfaces = { white: "白", black: "黒", output: "配信色" } as const;
const store = useStore();
const imageMode = ref(Boolean(props.layout.background.image));
const preview = ref(false);
const copied = ref("");
const error = ref("");
const imageName = computed(() => {
  const image = store.images.find(item => item.id === props.layout.background.image);
  return image && assetName(image);
});

/** 作業色を保持したまま、更新した出力設定だけを保存する。 */
const patch = (change: Partial<LayoutData["background"]>) => {
  store.updateLayout({ ...props.layout, background: { ...props.layout.background, ...change } });
};

/** OS に書き込めた色だけを完了通知で示す。 */
const copyColor = async () => {
  const color = props.layout.background.color;
  try {
    await navigator.clipboard.writeText(color);
    copied.value = color;
    error.value = "";
  } catch {
    error.value = "コピーできませんでした。背景色の欄から色を選んでコピーしてください。";
  }
};
</script>

<template>
  <div class="background-tray">
    <section class="output">
      <b>配信用の背景</b>
      <div class="studio-switch">
        <button :aria-pressed="!imageMode" @click="imageMode = false">単色</button>
        <button :aria-pressed="imageMode" @click="imageMode = true">画像{{ layout.background.image ? " ✓" : "" }}</button>
      </div>
      <div v-if="!imageMode" class="color">
        <InspectorColor label="配信用の背景" :value="layout.background.color" @change="patch({ color: $event })" />
        <button class="studio-button compact" aria-label="背景色をコピー" @click="copyColor"><StudioIcon name="copy" /></button>
      </div>
      <div v-else class="image">
        <button class="studio-button framed" @click="emit('chooseImage')">{{ layout.background.image ? "変更" : "画像を選択" }}</button>
        <button v-if="layout.background.image" class="studio-button" @click="patch({ image: '' })">解除</button>
      </div>
    </section>
    <section class="work">
      <b>編集中の表示</b>
      <div class="studio-switch">
        <button v-for="(label, value) in surfaces" :key="value" :aria-pressed="surface === value"
          @click="emit('update:surface', value)">{{ label }}</button>
      </div>
      <span v-if="imageMode" :title="imageName">{{ imageName ?? "背景色の上に画像を重ねます" }}</span>
      <span v-else>配信画面には反映されません</span>
    </section>
    <section>
      <b>出力の見本</b>
      <LayoutSample class="swatch" :layout="layout" />
    </section>
    <button class="studio-button framed preview" @click="preview = true"><StudioIcon name="preview" />合成見本を見る<StudioIcon name="right" /></button>
  </div>
  <EditorDialog v-if="preview" :icon="background" title="配信用の背景" :context="layout.name" @cancel="preview = false">
    <div class="studio-group">
      <LayoutSample :layout="layout" class="output-sample" />
      <button class="studio-button row" @click="copyColor">背景色<small>{{ layout.background.color }}</small><StudioIcon name="copy" /></button>
      <button class="studio-button row" @click="emit('chooseImage')">背景画像<small>{{ imageName || "未設定" }}</small><StudioIcon name="right" /></button>
      <div class="studio-info">背景色の上に画像を重ねます。編集用の白・黒は出力されません。</div>
    </div>
    <template #footer>
      <ElButton text @click="preview = false">キャンセル</ElButton>
      <ElButton type="primary" @click="preview = false; emit('update:surface', 'output')">配信色で確認</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-if="copied || error" :icon="copy" :title="error ? 'コピーできませんでした' : '背景色をコピーしました'"
    @cancel="copied = error = ''">
    <div v-if="error" class="studio-error" role="alert">{{ error }}</div>
    <div v-else class="studio-group">
      <div class="studio-info">配信用の背景　<i :style="{ backgroundColor: copied }" />{{ copied }}</div>
      OBS のクロマキーで同じ色を指定してください。
    </div>
    <template #footer><ElButton type="primary" @click="copied = error = ''">閉じる</ElButton></template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.background-tray {
  display: flex; align-items: center; gap: 24px; min-height: 148px; padding: 12px 24px; overflow-x: auto;
  section { display: flex; flex-direction: column; justify-content: flex-start; gap: 8px; flex-shrink: 0; min-height: 108px; }
  section + section { border-left: 1px solid var(--line); padding-left: 24px; }
  b, span { color: var(--muted); font-size: 14px; }
  span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 240px; }
  .output { width: 216px; }
  .work { width: 272px; }
  .color, .image { display: flex; align-items: center; gap: 8px; }
  .color :deep(.el-input__wrapper) { background: transparent; box-shadow: none; padding: 0; }
  .color :deep(.el-input__wrapper.is-focus) { box-shadow: 0 0 0 1px var(--accent); }
  .color :deep(.el-input__prefix)::after { content: "#"; font-size: 16px; }
  .color :deep(.el-input__inner) { font-size: 16px; }
  .color :deep(.el-color-picker), .color :deep(.el-color-picker__trigger) { width: 56px; height: 32px; }
  .color :deep(p) { color: var(--danger); font-size: 12px; }
  .swatch { width: clamp(160px, 19vw, 240px); height: 80px; }
  .preview { margin-left: auto; }
  @media (max-width: 1120px) {
    gap: 16px; padding-inline: 16px;
    section + section { padding-left: 16px; }
    .work { width: 232px; }
    .preview { font-size: 14px; padding: 0 12px; }
  }
}
.output-sample { height: 168px; }
i { width: 56px; height: 32px; border-radius: 6px; border: 1px solid var(--edge); }
</style>
