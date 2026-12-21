<script setup lang="ts">
/** 取り込み、閲覧、見本、四辺のリセット確認を1つのダイアログで扱う。 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { getStoredImageSource } from "@shared/imageAssets";
import type { ImageDimensions } from "@shared/keyAppearance";
import type { LayoutItemImage } from "@shared/types";
import { assetLabels, assetName } from "@/composables/edit/imageRequest";
import { imageSize, readImage } from "@/composables/edit/imageLoading";
import { useStore } from "@/store";
import selectIcon from "@/assets/editor/pickImage.svg?url";
import reviewIcon from "@/assets/editor/checkPreview.svg?url";
import resetIcon from "@/assets/editor/resetEdges.svg?url";
import folderIcon from "@/assets/editor/openFolder.svg?url";
import errorIcon from "@/assets/editor/badImage.svg?url";
import EditorDialog from "./EditorDialog.vue";
import StudioIcon from "./StudioIcon.vue";
import ImageTiles from "./ImageTiles.vue";

const props = defineProps<{
  context: string;
  original?: string;
  reset?: boolean;
  browse?: boolean;
  upload?: boolean;
  initial?: LayoutItemImage;
}>();
const emit = defineEmits<{ close: []; choose: [id: string]; place: [image: LayoutItemImage, size: ImageDimensions] }>();
const store = useStore();
const labels = computed(() => assetLabels(store.images));
const picker = ref<HTMLInputElement>();
const step = ref<"library" | "import" | "preview" | "reset" | "error">(props.upload ? "import" : "library");
const selected = ref<LayoutItemImage>();
const dimensions = ref<ImageDimensions>();
const busy = ref(false);
const failedName = ref("");
const error = ref("");
const dragging = ref(false);
let active = true;
const heading = computed(() => ({
  library: props.browse ? "画像ライブラリ" : "画像を選択", import: "画像を取り込む",
  preview: props.browse ? "画像の見本" : "差し替えを確認",
  reset: "四隅の調整をリセットしますか？", error: "画像を読み込めませんでした"
})[step.value]);
const icons = { library: selectIcon, preview: reviewIcon, import: folderIcon, reset: resetIcon, error: errorIcon };

/** 既存画像が破損していても適用中の画像を維持する。 */
const preview = async (image: LayoutItemImage) => {
  if (busy.value) return;
  busy.value = true;
  try {
    dimensions.value = await imageSize(getStoredImageSource(image.id));
    if (!active) return;
    selected.value = image;
    step.value = "preview";
  } catch {
    failedName.value = assetName(image);
    error.value = "この画像を開けません。別の画像を選び直してください。";
    step.value = "error";
  } finally {
    busy.value = false;
  }
};

/** 取り込み済みの画像だけを一覧に追加する。対象へはまだ割り当てない。 */
const uploadFile = async (file?: File) => {
  dragging.value = false;
  if (!file || busy.value) return;
  busy.value = true;
  failedName.value = file.name;
  try {
    const input = await readImage(file);
    if (!active) return;
    const saved = await window.kemosikaApi.saveImageBuffer(input);
    await store.getImages();
    if (!active) return;
    selected.value = store.images.find(item => item.id === saved.id);
    if (!selected.value) throw new Error("画像一覧を開き直してください。");
    if (props.browse) dimensions.value = await imageSize(getStoredImageSource(selected.value.id));
    step.value = "preview";
  } catch (cause) {
    error.value = cause instanceof Error && !cause.message.includes("Error invoking") ? cause.message :
      "画像を保存できませんでした。空き容量を確認して選び直してください。";
    step.value = "error";
  } finally {
    busy.value = false;
  }
};

/** 同じファイルを再選択した場合も change が発火するようにする。 */
const picked = () => {
  if (!picker.value) return;
  const file = picker.value.files?.[0];
  picker.value.value = "";
  void uploadFile(file);
};

/** 同一画像には確認も履歴も不要。別の画像で既存の四辺が失われる場合だけ確認する。 */
const apply = () => {
  if (!selected.value || props.browse) return;
  if (props.original === selected.value.id) return emit("close");
  if (props.reset && step.value !== "reset") step.value = "reset";
  else emit("choose", selected.value.id);
};
onMounted(() => { if (props.initial) void preview(props.initial); });
onBeforeUnmount(() => { active = false; });
</script>

<template>
  <EditorDialog :icon="icons[step]" :title="heading" :context="context" @cancel="emit('close')">
    <input ref="picker" type="file" accept="image/png,image/jpeg,image/svg+xml" hidden @change="picked" />
    <div v-if="busy" class="studio-info" role="status">画像を読み込んでいます…</div>
    <div v-show="!busy && (step === 'library' || step === 'import')" class="studio-group">
      <div v-show="step === 'library'" class="studio-group">
        <div class="library-heading"><b>ライブラリ</b><button class="studio-button" @click="step = 'import'">画像を取り込む</button></div>
        <ImageTiles v-if="store.images.length" :images="store.images" :active="original" @choose="preview" />
        <div v-else class="studio-info">まだ画像がありません。最初の画像を取り込んでください。</div>
      </div>
      <button class="drop-area" :class="{ dragging, tall: step === 'import' }" @click="picker?.click()"
        @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="uploadFile($event.dataTransfer?.files[0])">
        <StudioIcon :name="step === 'library' ? 'importImage' : 'dropImage'" />
        <b>{{ step === "library" ? "ここにドロップ、またはファイルを選択" : "ファイルを選択" }}</b>
        <span v-if="step === 'import'">ファイルをここにドロップ</span>
      </button>
      <small>PNG・JPEG・SVG　1件10 MiBまで。取り込んだ画像はライブラリに残ります。</small>
    </div>
    <div v-if="!busy && step === 'error'" class="studio-group">
      <p role="alert" class="studio-error">{{ error }}</p>
      <b class="filename">{{ failedName }}</b>
      <div class="studio-info">取り込み前の画像と設定を保持しています。</div>
    </div>
    <div v-else-if="!busy && (step === 'preview' || step === 'reset') && selected" class="studio-group">
      <div class="studio-info sample">
        <slot :id="selected.id"><img :src="getStoredImageSource(selected.id)" alt="" /></slot>
      </div>
      <div v-if="step === 'preview'" class="library-heading">
        <strong class="filename">{{ labels.get(selected.id) ?? assetName(selected) }}</strong>
        <button class="studio-button" @click="step = 'library'">選び直す</button>
      </div>
      <div v-if="step === 'reset'" class="studio-info">元の画像に合わせた四辺の値がリセットされます。<br />もう一方の画像の設定は変わりません。</div>
      <div v-else-if="!browse" class="studio-info">{{ original === selected.id ? "現在と同じ画像です。設定は変わりません。" : "指定した画像だけを変更します。位置とサイズはそのままです。" }}</div>
      <small v-else>飾りは入力に反応しない画像です。飾りを含むレイアウトは対応版で開けます。</small>
    </div>
    <template #footer>
      <ElButton text @click="emit('close')">{{ step === "reset" ? "変更しない" : browse && step === "preview" ? "閉じる" : "キャンセル" }}</ElButton>
      <ElButton v-if="!busy && step === 'import'" @click="step = 'library'">ライブラリに戻る</ElButton>
      <ElButton v-else-if="!busy && step === 'error'" @click="step = 'library'">選び直す</ElButton>
      <ElButton v-else-if="!busy && step === 'preview' && browse && selected && dimensions" type="primary"
        @click="emit('place', selected, dimensions)">飾りとして置く</ElButton>
      <ElButton v-else-if="!busy && step === 'preview' && !browse" type="primary" @click="apply">この画像を使う</ElButton>
      <ElButton v-else-if="!busy && step === 'reset'" type="primary" @click="apply">画像を変更</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.library-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.library-heading button { color: var(--accent); padding: 0 4px; }
.filename { overflow-wrap: anywhere; }
.drop-area {
  display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 76px;
  background: #f6f9ff; border: 1px dashed #afc6fb; border-radius: 12px; color: var(--accent); cursor: pointer;
  &.tall { min-height: 200px; flex-direction: column; }
  &.dragging, &:hover { background: var(--soft); border-color: var(--accent); }
  > * { pointer-events: none; }
}
small { text-align: center; color: var(--muted); font-size: 14px; }
.sample { height: 176px; justify-content: center; }
.sample img { width: 100%; height: 100%; object-fit: contain; }
</style>
