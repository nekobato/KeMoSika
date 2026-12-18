<script setup lang="ts">
/** 試着対象を変えずに、プリセット・作成・読み込み・複製・書き出しを行う。 */
import { computed, onMounted, ref, shallowRef } from "vue";
import { keyPresets, type KeyStyle } from "@shared/keyStyles";
import { useStore } from "@/store";
import StyleSample from "./StyleSample.vue";
import StyleNameDialog from "./StyleNameDialog.vue";
import StyleMaker from "./StyleMaker.vue";
import StyleReader from "./StyleReader.vue";
import StudioIcon from "./StudioIcon.vue";
import EditorDialog from "./EditorDialog.vue";
import upload from "@/assets/editor/upload.svg?url";

const props = defineProps<{ current?: KeyStyle; pressed: boolean }>();
const emit = defineEmits<{ try: [style: KeyStyle]; press: [value: boolean]; layouts: [] }>();
const store = useStore();
const personal = ref(false);
const styles = shallowRef<KeyStyle[]>([]);
const chosen = shallowRef<KeyStyle>();
const modal = ref<"create" | "read" | "copy" | "export">();
const busy = ref(false);
const error = ref("");
const message = ref("");
const displayed = computed(() => personal.value ? styles.value : keyPresets);

/** 一覧の取得に失敗してもプリセットと試着は継続できる。 */
const load = async () => {
  const previous = styles.value;
  try {
    const entries = await window.kemosikaApi.listStyles();
    if (previous === styles.value) styles.value = [...entries].reverse();
    error.value = "";
  } catch { error.value = "一覧を開けませんでした。もう一度お試しください。"; }
};
onMounted(load);

/** スタイル保存は試着中の値を変えない。 */
const saved = (style: KeyStyle) => {
  styles.value = [style, ...styles.value];
  modal.value = undefined;
  personal.value = true;
  chosen.value = style;
  error.value = "";
  message.value = "保存しました。選ぶと試着できます";
};

/** 試着はカード自体のクリックに限定し、付随するメニューを区別する。 */
const tryOn = (style: KeyStyle) => {
  if (personal.value) chosen.value = style;
  message.value = "";
  emit("try", style);
};

/** 複製と出力の対象が見えていないときは操作を出さない。 */
const manage = (style: KeyStyle) => {
  chosen.value = chosen.value?.id === style.id ? undefined : style;
  message.value = "";
};

/** 同じ素材と色を参照し、別名で新規追加する。 */
const duplicate = async (name: string) => {
  if (!chosen.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const result = await window.kemosikaApi.saveStyle({ style: { ...chosen.value, name }, automatic: false });
    if (result.kind === "saved") {
      store.images = result.images;
      saved(result.style);
    } else {
      await load();
      error.value = "この名前はすでに使われています。名前を変更してください。";
    }
  } catch { error.value = "複製できませんでした。元画像と保存先を確認してください。"; }
  finally { busy.value = false; }
};

/** 出力中の押し直しを防ぎ、ファイル選択の取消では再試行できるようにする。 */
const share = async () => {
  if (!chosen.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const result = await window.kemosikaApi.exportStyle(chosen.value.id);
    if (result.canceled) return;
    modal.value = undefined;
    message.value = "書き出しました";
  } catch { error.value = "書き出せませんでした。元画像と保存先を確認してください。"; }
  finally { busy.value = false; }
};

/** スタイルの読み込みから、レイアウト全体の読み込みへ切り替える。 */
const layouts = () => {
  modal.value = undefined;
  emit("layouts");
};
</script>

<template>
  <div class="style-shelf">
    <div class="actions">
      <div class="studio-switch">
        <button :aria-pressed="!personal" @click="personal = false; message = ''">プリセット</button>
        <button :aria-pressed="personal" @click="personal = true">マイスタイル</button>
      </div>
      <div class="studio-switch states">
        <button :aria-pressed="!pressed" @click="emit('press', false)">通常</button>
        <button :aria-pressed="pressed" @click="emit('press', true)">押したとき</button>
      </div>
      <div class="commands">
        <button v-if="personal" class="studio-button framed" @click="modal = 'read'"><StudioIcon name="download" />読み込み</button>
        <button class="studio-button framed" @click="modal = 'create'"><StudioIcon name="picture" />画像から作る</button>
      </div>
    </div>
    <div v-if="personal && error && !modal" class="studio-error empty" role="alert">
      {{ error }}<button class="studio-button framed" @click="load">再試行</button>
    </div>
    <div v-else-if="personal && !styles.length" class="studio-info empty">
      <StudioIcon name="activePalette" />
      <div><b>よく使う見た目を保存できます</b><br />1枚の画像から、横長のキーや押下の見た目も作れます。</div>
    </div>
    <div v-else class="gallery">
      <div class="styles">
        <div v-for="style in displayed" :key="style.id" class="entry">
          <button class="style" :aria-pressed="style.id === current?.id" :aria-label="style.name + ' を試着'"
            :title="style.name" @click="tryOn(style)">
            <span :class="personal ? 'custom' : style.id">
              <StyleSample :style-data="style" :pressed="pressed" />
              <StudioIcon v-if="style.id === current?.id" name="chosen" />
            </span>
            <b :class="{ titled: personal }">{{ style.name }}</b>
          </button>
          <button v-if="personal" class="studio-button compact manage" :aria-label="style.name + ' の操作'"
            :aria-expanded="chosen?.id === style.id" @click="manage(style)"><StudioIcon name="more" /></button>
        </div>
      </div>
      <div v-if="personal && chosen" class="file-tools">
        <div>
          <button class="studio-button" @click="modal = 'copy'"><StudioIcon name="copy" />複製</button>
          <button class="studio-button" @click="modal = 'export'"><StudioIcon name="upload" />書き出し</button>
        </div>
        <small v-if="message" role="status" :title="message">{{ message }}</small>
        <b v-else :title="chosen.name">{{ chosen.name }}</b>
      </div>
    </div>
  </div>
  <StyleMaker v-if="modal === 'create'" :styles="styles" @cancel="modal = undefined" @saved="saved" />
  <StyleReader v-if="modal === 'read'" @cancel="modal = undefined" @saved="saved" @layouts="layouts" />
  <StyleNameDialog v-if="modal === 'copy' && chosen" :style-data="chosen" :styles="styles" duplicate :busy="busy"
    :error="error" @cancel="modal = undefined; error = ''" @save="duplicate" />
  <EditorDialog v-if="modal === 'export' && chosen" title="スタイルを書き出す" :context="chosen.name" :icon="upload" :busy="busy"
    @cancel="modal = undefined; error = ''">
    <div class="studio-group">
      <div class="studio-info"><StyleSample :style-data="chosen" wide /></div>
      <b>含めるもの　通常・押下の画像、四辺、文字色</b>
      <div class="studio-info">キーの配置、入力の割り当て、表示名は含みません。</div>
      <div v-if="error" role="alert" class="studio-error">{{ error }}</div>
    </div>
    <template #footer>
      <ElButton text :disabled="busy" @click="modal = undefined; error = ''">キャンセル</ElButton>
      <ElButton type="primary" :loading="busy" @click="share">書き出す</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.style-shelf { padding: 12px 24px 16px; display: grid; gap: 12px; }
.actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.studio-switch button { min-width: 108px; min-height: 32px; }
.commands, .gallery { display: flex; gap: 12px; }
.gallery { align-items: flex-start; }
.styles { display: grid; flex: 1; overflow-x: auto; min-width: 0; scrollbar-width: thin; column-gap: 16px; grid-auto-flow: column; grid-auto-columns: calc((100% - 48px) / 4); }
.gallery:has(.file-tools) .styles { grid-auto-columns: calc((100% - 32px) / 3); }
.entry { position: relative; min-width: 0; }
.manage { position: absolute; bottom: 0; right: 0; min-height: 32px; }
.file-tools {
  width: calc((100% - 48px) / 4); display: grid; align-content: start; gap: 8px; text-align: center;
  > div { display: flex; justify-content: center; align-items: center; border-radius: 12px; background: var(--paper); height: 84px; }
  button { padding: 0 12px; font-size: 14px; }
  small { color: var(--accent); font-size: 13px; }
}
.file-tools b, .file-tools small, .style b { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; font-weight: 600; }
.style b.titled { padding: 0 40px; }
.style .custom { background: #edf3f9; }
.empty { display: flex; align-items: center; gap: 12px; }
.style {
  width: 100%; cursor: pointer; display: grid; grid-template-columns: minmax(0,1fr); gap: 8px; border: 0; padding: 0; border-radius: 12px; min-width: 0;
  background: none; color: var(--ink); font-size: 15px; font-weight: 600;
  > span { display: block; border: 2px solid transparent; position: relative; border-radius: 12px; padding-block: 4px; }
  img { position: absolute; top: 8px; right: 8px; }
  .sky { background: #dfedff; } .night { background: #23385f; } .retro { background: #ffcc8c; } .simple { background: #f5f7fa; }
  &:hover, &[aria-pressed=true] { color: var(--accent); > span { border-color: var(--accent); } }
}
.empty { min-height: 112px; justify-content: center; }
@media (max-height: 700px) {
  .style-shelf { padding-block: 8px; gap: 8px; }
  .style { gap: 4px; > span { padding: 0; } }
  .empty { min-height: 104px; }
  .file-tools { gap: 4px; > div { height: 76px; } }
}
</style>
