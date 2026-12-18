<script setup lang="ts">
/** 1個だけの外観変更。標準表示の間も割り当て済み画像と四辺を維持する。 */
import { computed, nextTick, ref, watch } from "vue";
import type { KeyboardKeyData, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import { replaceKeyImage, resolveKeyAppearance } from "@shared/keyAppearance";
import { resolveKeyboardKeyImages } from "@shared/imageAssets";
import { presetName } from "@shared/keyStyles";
import { itemName } from "@/composables/edit/selection";
import { assetName } from "@/composables/edit/imageRequest";
import { useStore } from "@/store";
import resetIcon from "@/assets/editor/resetEdges.svg?url";
import pressedIcon from "@/assets/editor/captureKey.svg?url";
import SliceDialog from "./SliceDialog.vue";
import ItemThumbnail from "./ItemThumbnail.vue";
import StudioIcon from "./StudioIcon.vue";
import EditorDialog from "./EditorDialog.vue";

const props = defineProps<{ item: KeyboardKeyData }>();
const emit = defineEmits<{ change: [item: KeyboardKeyData]; image: [slot: KeyboardKeyImageState] }>();
const store = useStore();
const appearance = computed(() => resolveKeyAppearance(props.item));
const images = computed(() => resolveKeyboardKeyImages(props.item.images));
const standard = computed(() => appearance.value.type === "standard");
const name = computed(() => {
  const asset = store.images.find(image => image.id === images.value.keyDefault);
  return standard.value ? "標準" : presetName(props.item) ?? (asset ? assetName(asset) : "画像");
});
const dialog = ref<"standard" | "pressed" | "inherit" | "auto">();
const slicing = ref<KeyboardKeyImageState>();
const pressed = ref<HTMLButtonElement>();
const context = computed(() => itemName(props.item));

/** プレビューに使う方式だけを切り替える。 */
const mode = (type: "standard" | "image") => {
  emit("change", { ...props.item, appearance: { ...appearance.value, type } });
  dialog.value = undefined;
};

/** 通常側の設定を継承するとき、失われる個別値がある場合だけ確認する。 */
const inherit = () => {
  if (images.value.keyActive && appearance.value.nineSlice?.keyActive && dialog.value !== "inherit") {
    dialog.value = "inherit";
    return;
  }
  if (images.value.keyActive) emit("change", replaceKeyImage(props.item, "keyActive", ""));
  dialog.value = undefined;
};

const generating = ref(false);
const generationFailed = ref(false);

/** 透過を保って通常画像から押下を作り、同寸の四辺を複製する。 */
const generate = async () => {
  if (generating.value) return;
  if (appearance.value.nineSlice?.keyActive && dialog.value !== "auto") {
    dialog.value = "auto";
    return;
  }
  const source = images.value.keyDefault;
  const id = props.item.id;
  generationFailed.value = false;
  generating.value = true;
  try {
    const saved = await window.kemosikaApi.createPressed(source);
    store.images.push(saved);
    if (id !== props.item.id || source !== images.value.keyDefault) return;
    const key = replaceKeyImage(props.item, "keyActive", saved.id);
    const normal = appearance.value.nineSlice?.keyDefault;
    if (normal && key.appearance?.nineSlice) key.appearance.nineSlice.keyActive = { ...normal };
    emit("change", key);
    dialog.value = undefined;
  } catch {
    generationFailed.value = true;
    dialog.value = "pressed";
  } finally {
    generating.value = false;
  }
};

/** 選んだ画像の四辺だけを反映する。 */
const saveEdges = (value?: NineSliceInsets) => {
  const side = slicing.value;
  if (!side) return;
  const nineSlice = { ...appearance.value.nineSlice };
  if (value) nineSlice[side] = value;
  else delete nineSlice[side];
  emit("change", { ...props.item, appearance: { type: "image", nineSlice } });
  slicing.value = undefined;
};

watch(() => props.item.images.keyActive, async () => {
  if (dialog.value === "pressed") {
    dialog.value = undefined;
    await nextTick();
    pressed.value?.focus({ preventScroll: true });
  }
});
</script>

<template>
  <div class="appearance-name"><span>スタイル</span><b :title="name">{{ name }}</b></div>
  <div class="studio-split samples">
    <button class="studio-button" aria-label="通常画像を選択" @click="emit('image', 'keyDefault')">
      <ItemThumbnail :item="item" :size="80" /><span>通常<StudioIcon name="right" /></span>
    </button>
    <button ref="pressed" class="studio-button" aria-label="押したときの表現" @click="generationFailed = false; dialog = 'pressed'">
      <ItemThumbnail :item="item" :size="80" pressed /><span>押したとき<StudioIcon name="right" /></span>
    </button>
  </div>
  <template v-if="!standard">
    <button class="studio-button fine-tune" @click="slicing = 'keyDefault'">
      四隅を保つ<small>{{ appearance.nineSlice?.keyDefault ? "微調整" : "オフ" }}</small><StudioIcon name="right" />
    </button>
    <button class="studio-button framed" @click="dialog = 'standard'">標準の外観に戻す</button>
  </template>
  <button v-else class="studio-button framed" @click="mode('image')">画像表示に切り替える</button>
  <EditorDialog v-if="dialog === 'standard'" :icon="resetIcon" :context="context" title="標準の外観に戻しますか？" @cancel="dialog = undefined">
    <div class="studio-info">選択したキーだけを標準表示にします。<br />割り当てた画像は、画像表示に切り替えると再び使えます。</div>
    <template #footer>
      <ElButton text @click="dialog = undefined">キャンセル</ElButton>
      <ElButton type="primary" @click="mode('standard')">標準に戻す</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-if="dialog === 'pressed'" :icon="pressedIcon" :context="context" :busy="generating" title="押したときの表現" @cancel="dialog = undefined">
    <div class="studio-group">
      <div class="studio-info current"><ItemThumbnail :item="item" :size="80" /><StudioIcon name="right" /><ItemThumbnail :item="item" pressed :size="80" /></div>
      <div v-if="generationFailed" class="studio-error" role="alert">押下画像を作れませんでした。通常画像を選び直すか、別の画像を指定してください。</div>
      <button class="studio-button row" :disabled="generating" :aria-pressed="!images.keyActive && !standard" @click="inherit">
        <StudioIcon name="inherit" />通常と同じ<small>画像と四辺を引き継ぐ</small><StudioIcon name="right" />
      </button>
      <button class="studio-button row" :disabled="generating" @click="generate">
        <StudioIcon name="sun" />自動<small>{{ generating ? "作成中…" : "通常画像から作成" }}</small><StudioIcon name="right" />
      </button>
      <button class="studio-button row" :disabled="generating" @click="emit('image', 'keyActive')">
        <StudioIcon name="pictureChoice" />別の画像<small>ライブラリから選択</small><StudioIcon name="right" />
      </button>
    </div>
    <template #footer>
      <ElButton text :disabled="generating" @click="dialog = undefined">キャンセル</ElButton>
      <ElButton :disabled="generating" v-if="images.keyActive && !standard" @click="slicing = 'keyActive'">押下の微調整</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-if="dialog === 'auto'" :busy="generating" title="押下の画像と四辺を作り直しますか？" :icon="resetIcon"
    :context="context" @cancel="dialog = 'pressed'">
    <div class="studio-info">押下に設定した画像と四辺を、通常画像から作った見た目に変更します。</div>
    <template #footer>
      <ElButton text :disabled="generating" @click="dialog = 'pressed'">変更しない</ElButton>
      <ElButton type="primary" :loading="generating" @click="generate">自動で作る</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-if="dialog === 'inherit'" title="四隅の調整をリセットしますか？" :icon="resetIcon" :context="context" @cancel="dialog = 'pressed'">
    <div class="studio-info">押下画像の四辺を解除し、通常画像の四辺を使います。通常画像の設定は変わりません。</div>
    <template #footer>
      <ElButton text @click="dialog = 'pressed'">変更しない</ElButton>
      <ElButton type="primary" @click="inherit">通常と同じにする</ElButton>
    </template>
  </EditorDialog>
  <SliceDialog v-if="slicing" :item="item" :state="slicing" :image-id="images[slicing]" @cancel="slicing = undefined" @change="saveEdges" />
</template>

<style scoped lang="scss">
.appearance-name { display: flex; color: var(--muted); align-items: center; justify-content: space-between; gap: 16px; }
.appearance-name > span { flex: none; }
.appearance-name b { color: var(--ink); text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
.samples button { flex-direction: column; padding: 8px 4px; background: var(--paper); font-size: 14px; }
.samples button > span { display: flex; align-items: center; gap: 4px; }
.fine-tune { padding-inline: 0; justify-content: space-between; }
.fine-tune small { margin-left: auto; color: var(--accent); font-size: 14px; }
.current { justify-content: center; }
</style>
