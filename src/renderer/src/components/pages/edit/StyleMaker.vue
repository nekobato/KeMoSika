<script setup lang="ts">
/** 画像1枚からマイスタイルを作成する。作成画面を離れるまで編集中のレイアウトに触れない。 */
import { computed, onBeforeUnmount, provide, ref } from "vue";
import { initialStyleColor, maxStyleName, styleExample, styleInsets, type KeyStyle } from "@shared/keyStyles";
import type { KeyboardKeyAppearance, KeyboardKeyImageState, NineSliceInsets } from "@shared/types";
import { initialInsets } from "@shared/keyAppearance";
import { displayImageKey, useDisplayImage } from "@/composables/visualizer/useDisplayImage";
import { assetName } from "@/composables/edit/imageRequest";
import { imageSize } from "@/composables/edit/imageLoading";
import { toRawDeep } from "@/utils/toRawDeep";
import { useStore } from "@/store";
import StyleAdjust from "./StyleAdjust.vue";
import StyleNameDialog from "./StyleNameDialog.vue";
import TextColor from "./TextColor.vue";
import StyleSample from "./StyleSample.vue";
import ImageLibrary from "./ImageLibrary.vue";
import EditorDialog from "./EditorDialog.vue";
import StudioIcon from "./StudioIcon.vue";

defineProps<{ styles: KeyStyle[] }>();
const emit = defineEmits<{ cancel: []; saved: [style: KeyStyle] }>();
const store = useStore();
const original = useDisplayImage();
const name = ref("");
const color = ref<string>();
const normal = ref("");
const separate = ref("");
const generated = ref("");
const pressed = ref(false);
const mode = ref<"same" | "auto" | "custom">("auto");
const enabled = ref(true);
type Edges = NonNullable<KeyboardKeyAppearance["nineSlice"]>;
const edges = ref<Edges>({});
const automaticEdges = ref<NineSliceInsets>();
const selecting = ref<KeyboardKeyImageState | undefined>("keyDefault");
const adjusting = ref(false);
const renaming = ref(false);
const nameField = ref<HTMLInputElement>();
const normalButton = ref<HTMLButtonElement>();
const pressedButton = ref<HTMLButtonElement>();
const adjustButton = ref<HTMLButtonElement>();
const controls = { name: nameField, keyDefault: normalButton, keyActive: pressedButton, adjust: adjustButton };
const returnTo = ref<keyof typeof controls>("name");
const busy = ref(false);
const generating = ref(false);
const error = ref("");
const temporary = ":pressed-preview";
let request = 0;
const resolveImage = (id: string) => id === temporary ? generated.value : original(id);
provide(displayImageKey, resolveImage);

const styleData = computed<KeyStyle>(() => {
  const active = mode.value === "custom" ? separate.value : mode.value === "auto" && generated.value ? temporary : "";
  const slices: Edges = {};
  if (enabled.value && edges.value.keyDefault) slices.keyDefault = edges.value.keyDefault;
  if (enabled.value && active) {
    const pressedEdges = mode.value === "auto" ? automaticEdges.value : edges.value.keyActive;
    if (pressedEdges) slices.keyActive = pressedEdges;
  }
  return {
    id: "draft", name: name.value.trim(), color: color.value ?? initialStyleColor(normal.value),
    images: { keyDefault: normal.value, keyActive: active },
    appearance: { type: "image", ...(enabled.value ? { nineSlice: styleInsets(slices, mode.value === "auto" && !!active) } : {}) }
  };
});
const sample = computed(() => styleExample(styleData.value, "W", 80, 0));
const valid = computed(() => !busy.value && !generating.value && normal.value && name.value.trim() &&
  (mode.value === "same" || styleData.value.images.keyActive));

/** 別画面から戻ったとき、開くアニメーション中に移したフォーカスは奪わない。 */
const restoreField = () => {
  const active = document.activeElement;
  const target = controls[returnTo.value].value;
  if (!target || (active !== document.body && active !== target.closest(".el-dialog"))) return;
  target.focus();
};

/** 応答が逆順で届いたとき、古い画像の結果を新しい試着に使わない。 */
const generate = async () => {
  const stamp = ++request;
  mode.value = "auto";
  error.value = "";
  if (generated.value) return;
  generating.value = true;
  try {
    const png = await window.kemosikaApi.previewPressed(normal.value);
    if (stamp === request) generated.value = png;
  } catch {
    if (stamp === request) error.value = "押下画像を作成できません。通常画像を選び直すか、「通常と同じ」「別の画像」をお試しください。";
  } finally {
    if (stamp === request) generating.value = false;
  }
};

/** 同じ画像へ戻す場合は手動調整を保持する。 */
const choose = async (id: string) => {
  const side = selecting.value;
  if (!side) return;
  selecting.value = undefined;
  error.value = "";
  try {
    const size = await imageSize(original(id));
    if (side === "keyDefault" && id !== normal.value) {
      const image = store.images.find(asset => asset.id === id);
      if (!name.value && image) name.value = assetName(image).slice(0, maxStyleName);
      normal.value = id;
      generated.value = "";
      automaticEdges.value = undefined;
      edges.value.keyDefault = initialInsets(size);
      if (mode.value === "auto") await generate();
    } else if (side === "keyActive") {
      if (id !== separate.value) edges.value.keyActive = initialInsets(size);
      separate.value = id;
      mode.value = "custom";
    }
  } catch {
    error.value = "画像を開けません。別の画像を選び直してください。";
  }
};

/** 手動で調整した押下側だけ通常画像との連動を解除する。 */
const adjusted = (draft: Edges) => {
  edges.value.keyDefault = draft.keyDefault;
  if (mode.value === "auto") automaticEdges.value = draft.keyActive;
  if (mode.value === "custom") edges.value.keyActive = draft.keyActive;
  adjusting.value = false;
};

/** 作成途中の参照とプレビュー用 URL を保存データに含めない。 */
const save = async (newName = name.value.trim()) => {
  if (!valid.value) return;
  busy.value = true;
  error.value = "";
  try {
    const style = toRawDeep(styleData.value);
    style.name = newName;
    if (mode.value === "auto") style.images.keyActive = normal.value;
    const result = await window.kemosikaApi.saveStyle({ style, automatic: mode.value === "auto" });
    if (result.kind === "conflict") {
      name.value = newName;
      returnTo.value = "name";
      renaming.value = true;
    } else {
      store.images = result.images;
      emit("saved", result.style);
    }
  } catch {
    error.value = "保存できませんでした。画像と空き容量を確認して、もう一度お試しください。";
  } finally {
    busy.value = false;
  }
};
onBeforeUnmount(() => { request++; });
</script>

<template>
  <ImageLibrary v-if="selecting" :context="selecting === 'keyDefault' ? '画像から作る  /  通常' : '画像から作る  /  押したとき'"
    :original="selecting === 'keyDefault' ? normal : mode === 'custom' ? separate : undefined"
    :reset="!!(selecting === 'keyDefault' ? normal : separate) && enabled"
    @close="normal ? selecting = undefined : emit('cancel')" @choose="choose" />
  <StyleAdjust v-else-if="adjusting" :style-data="styleData" :pressed="pressed"
    :inherit-pressed="mode === 'auto' && !automaticEdges" @cancel="adjusting = false" @change="adjusted" />
  <StyleNameDialog v-else-if="renaming" :styles="styles" :style-data="styleData" :busy="busy"
    :error="error" @cancel="renaming = false; error = ''" @save="save" />
  <EditorDialog v-else title="画像から作る" :width="920" :busy="busy" @opened="restoreField" @cancel="emit('cancel')">
    <template #tools>
      <label class="title" for="new-style">スタイル名</label>
      <label class="studio-field title-input"><input id="new-style" ref="nameField" v-model="name" :maxlength="maxStyleName" /></label>
    </template>
    <div class="studio-group">
      <div v-if="error" class="studio-error" role="alert">{{ error }}</div>
      <div class="studio-split">
        <section>
          <header>通常
            <button ref="normalButton" class="studio-button framed" :disabled="busy || generating"
              @click="returnTo = 'keyDefault'; selecting = 'keyDefault'">画像を変更</button>
          </header>
          <div class="asset"><img v-if="normal" :src="original(normal)" alt="通常画像" /></div>
        </section>
        <section>
          <header>押したとき
            <div class="studio-switch">
              <button :aria-pressed="mode === 'same'" :disabled="generating || busy" @click="mode = 'same'; error = ''">通常と同じ</button>
              <button :aria-pressed="mode === 'auto'" :disabled="generating || busy" @click="generate">自動</button>
              <button ref="pressedButton" :aria-pressed="mode === 'custom'" :disabled="generating || busy"
                @click="returnTo = 'keyActive'; selecting = 'keyActive'">別の画像</button>
            </div>
          </header>
          <div class="asset">
            <span v-if="generating" role="status">生成中…</span>
            <button v-else-if="mode === 'auto' && !generated" class="studio-button framed" @click="generate">もう一度作る</button>
            <img v-else-if="normal" :src="resolveImage(styleData.images.keyActive || normal)" alt="押下画像" />
          </div>
        </section>
      </div>
      <section>
        <header>仕上がり
          <div class="studio-switch">
            <button :aria-pressed="!pressed" @click="pressed = false">通常</button>
            <button :aria-pressed="pressed" @click="pressed = true">押したとき</button>
          </div>
          <div class="color"><TextColor :targets="[sample]" compact @change="color = $event" /></div>
          <ElSwitch v-model="enabled" active-text="四隅を保つ" aria-label="四隅を保つ" />
          <button ref="adjustButton" class="studio-button framed" :disabled="!enabled || !normal || generating || busy"
            @click="returnTo = 'adjust'; adjusting = true">
            微調整<StudioIcon name="right" />
          </button>
        </header>
        <StyleSample :style-data="styleData" wide :pressed="pressed" />
      </section>
    </div>
    <template #footer>
      <ElButton text :disabled="busy" @click="emit('cancel')">キャンセル</ElButton>
      <ElButton type="primary" :loading="busy" :disabled="!valid" @click="save()">マイスタイルに保存</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.title { color: var(--muted); }
.title-input { width: 264px; }
section { overflow: hidden; border-radius: 12px; border: 1px solid var(--edge); background: var(--paper); }
header {
  display: flex; align-items: center; min-height: 56px; gap: 12px; font-size: 16px; font-weight: 700; padding: 8px 16px;
  > :first-child { margin-left: auto; }
}
.studio-switch button { flex: none; font-size: 14px; min-width: 60px; }
.color { width: 176px; }
.asset {
  background: repeating-conic-gradient(#ebf0f6 0 25%, white 0 50%) 0/20px 20px;
  height: clamp(144px, 24vh, 196px); display: grid; place-items: center;
  img { max-width: 300px; height: clamp(116px, 19vh, 152px); object-fit: contain; }
}
.wide { background: radial-gradient(#d5e1f3 1px, transparent 1px) center / 20px 20px; }
</style>
