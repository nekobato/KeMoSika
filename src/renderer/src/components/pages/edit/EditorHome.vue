<script setup lang="ts">
/** ホームでは元の配列と編集可能なコピーを区別し、別窓への出力を開始する。 */
import { computed, nextTick, ref, watch } from "vue";
import type { LayoutData } from "@shared/types";
import { useStore } from "@/store";
import BrowserDisplayDialog from "@/components/BrowserDisplayDialog.vue";
import { useBackgroundCopy } from "@/composables/edit/useBackgroundCopy";
import InputTest from "./InputTest.vue";
import eye from "@/assets/editor/checkPreview.svg?url";
import StyleReader from "./StyleReader.vue";
import EditorDialog from "./EditorDialog.vue";
import LayoutSample from "./LayoutSample.vue";
import StudioIcon from "./StudioIcon.vue";
import StudioBar from "./StudioBar.vue";
import download from "@/assets/editor/download.svg?url";
import upload from "@/assets/editor/upload.svg?url";
import duplicate from "@/assets/editor/duplicate.svg?url";

const props = defineProps<{
  layout?: LayoutData;
  source: "builtin" | "user" | null;
  busy: boolean;
  importing: boolean;
  importOpen: boolean;
  importError: string;
  error: string;
}>();
const emit = defineEmits<{
  select: [id: string];
  create: [template?: LayoutData, name?: string];
  edit: [];
  legacy: [];
  visualizer: [];
  export: [];
  import: [open: boolean];
  directory: [];
  file: [source: File];
  drop: [event: DragEvent];
  clearError: [];
}>();
const store = useStore();
const dialog = ref<"copy" | "export" | "check">();
const testing = ref(false);
const checkButton = ref<HTMLButtonElement>();
const broadcasting = ref(false);
const { copyColor, copied, error: copyError, clear } = useBackgroundCopy(() => props.layout?.background.color ?? "");

/** ホームから始めたテストにはコピー作成や編集セッションは不要。 */
const endTest = () => {
  testing.value = false;
  void nextTick(() => checkButton.value?.focus({ preventScroll: true }));
};
const name = ref("");
const over = ref(false);
const fileInput = ref<HTMLInputElement>();
const reader = ref<{ initial?: File }>();
const registered = ref("");
/** 読み込みに成功したときだけ登録先を知らせる。 */
const saved = (name: string) => {
  registered.value = name;
  reader.value = undefined;
};

/** レイアウトの入口でスタイルを選んだ場合は別の入口へ案内する。 */
const receive = (source: File) => {
  if (source.name.toLowerCase().endsWith(".kemosika-style")) reader.value = { initial: source };
  else emit("file", source);
};

/** フォルダーと複数項目のエラーは従来の読み込み処理に任せる。 */
const dropped = (event: DragEvent) => {
  over.value = false;
  if (props.importing) return;
  if (event.dataTransfer?.files.length === 1) receive(event.dataTransfer.files[0]);
  else emit("drop", event);
};
const activeRow = ref<HTMLElement>();
// 編集から戻ったときは選択が先に確定しているため、一覧が描画された時点でも追従する。
watch([activeRow, () => props.layout?.id], () => {
  testing.value = false;
  dialog.value = undefined;
  activeRow.value?.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest" });
}, { flush: "post" });

/** 組み込み配列は名前を決めたコピーで編集する。 */
const editOrCopy = () => {
  if (!props.layout) return;
  if (props.source === "user") emit("edit");
  else {
    name.value = props.layout.name;
    dialog.value = "copy";
  }
};

/** 飾りを含む原本はそのままに、明示的に選んだ場合だけ旧版向けのコピーを作成する。 */
const compatibleCopy = computed(() => {
  const source = props.layout;
  if (!source?.keys.some(item => item.type === "decoration")) return;
  return { ...source, keys: source.keys.filter(item => item.type !== "decoration") };
});

/** 同じファイルを選び直せるようにリセットする。 */
const pick = () => {
  const input = fileInput.value;
  const file = input?.files?.[0];
  if (file) receive(file);
  if (input) input.value = "";
};
</script>

<template>
  <div class="studio home" :inert="testing">
    <StudioBar :name="layout?.name">
      <button class="studio-button" @click="emit('legacy')">従来の画面へ</button>
      <RouterLink class="studio-button compact" title="設定" aria-label="設定" :to="{ name: 'Settings', query: { layoutId: layout?.id } }">
        <StudioIcon name="settings" />
      </RouterLink>
    </StudioBar>
    <aside>
      <div class="heading">
        <h2>レイアウト</h2>
        <button class="studio-button compact" :disabled="busy" aria-label="空のレイアウトを追加" @click="emit('create')"><StudioIcon name="create" /></button>
      </div>
      <nav ref="activeRow" aria-label="レイアウト一覧">
        <button v-for="item in store.layouts" :key="item.id" :aria-current="layout?.id === item.id"
          class="studio-button entry" :title="item.name" @click="emit('select', item.id)">
          <StudioIcon name="keyboard" /><span>{{ item.name }}</span>
        </button>
        <button class="studio-button" :disabled="busy" @click="emit('create')">
          <StudioIcon name="create" />新しいレイアウト
        </button>
        <h3>組み込み</h3>
        <details v-for="group in store.builtinLayoutTree" :key="group.id"
          :open="group.layouts.some(item => item.id === layout?.id) || group.id === 'us'">
          <summary>{{ group.name }}</summary>
          <button v-for="item in group.layouts" :key="item.id" class="studio-button entry"
            :aria-current="layout?.id === item.id" :title="item.name" @click="emit('select', item.id)">
            <StudioIcon name="duplicate" /><span>{{ item.name }}</span>
          </button>
        </details>
      </nav>
      <button class="studio-button import" @click="emit('import', true)"><StudioIcon name="download" />レイアウトを読み込む</button>
    </aside>
    <main v-if="layout">
      <div class="heading">
        <h1 :title="layout.name">{{ layout.name }}</h1>
        <span>{{ layout.width }} × {{ layout.height }}</span>
        <div class="state"><StudioIcon v-if="source === 'user'" name="saved" />{{ source === "user" ? "保存済み" : "組み込み" }}</div>
      </div>
      <LayoutSample class="artboard" :layout="layout" :padding="24" surface="white" />
      <div class="actions">
        <button class="studio-button" data-testid="layout-edit-button" @click="editOrCopy">
          <StudioIcon :name="source === 'builtin' ? 'duplicate' : 'edit'" />{{ source === 'builtin' ? 'コピーして編集' : '編集' }}
        </button>
        <button v-if="source === 'user'" class="studio-button" :disabled="busy" @click="dialog = 'export'">
          <StudioIcon name="upload" />書き出す
        </button>
        <div class="outputs">
          <BrowserDisplayDialog :layout="layout" :source="source" @active="broadcasting = $event" />
          <button class="studio-button primary" data-testid="layout-visualizer-button" @click="emit('visualizer')">ビジュアライザー</button>
        </div>
      </div>
      <button ref="checkButton" class="studio-button check" @click="clear(); dialog = 'check'"><StudioIcon name="eye" />配信前に入力と背景色を確認</button>
    </main>
  </div>
  <EditorDialog v-if="dialog === 'copy' && layout" :icon="duplicate" title="レイアウトをコピー" @cancel="dialog = undefined">
    <form id="layout-copy" class="studio-group" @submit.prevent="name.trim() && !busy && emit('create', layout, name.trim())">
      <LayoutSample :layout="layout" class="small-sample" surface="white" />
      <label class="studio-field"><span>レイアウト名</span><input v-model="name" maxlength="10000" autofocus required /></label>
      <p>組み込み配列はそのまま残ります。</p>
    </form>
    <template #footer>
      <ElButton text @click="dialog = undefined">キャンセル</ElButton>
      <ElButton type="primary" form="layout-copy" native-type="submit" :disabled="!name.trim() || busy">コピーして編集</ElButton>
    </template>
  </EditorDialog>
  <StyleReader v-if="reader" home :initial="reader.initial" @cancel="reader = undefined"
    @layouts="reader = undefined" @saved="saved($event.name)" />
  <EditorDialog v-else-if="registered" title="マイスタイルに読み込みました" :context="registered"
    @cancel="registered = ''; emit('import',false)">
    <div class="studio-info">編集画面の「スタイル」から試着できます。レイアウトは変更されていません。</div>
    <template #footer>
      <ElButton type="primary" @click="registered = ''; emit('import',false)">閉じる</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-else-if="importOpen" :icon="download" :busy="importing"
    :title="importError ? 'レイアウトを読み込めません' : 'レイアウトを読み込む'" context="レイアウト全体"
    @cancel="!importing && emit('import', false)">
    <div class="studio-group">
      <button class="drop studio-button" :class="{ over }" data-testid="layout-import-drop-area"
        :disabled="importing" @click="fileInput?.click()" @dragover.prevent="over = true"
        @dragleave.prevent="over = false" @drop.prevent="dropped">
        <StudioIcon name="folder" />レイアウトをここにドロップ
        <small>.kemosika-layout / .zip またはフォルダーを1つ選択</small>
      </button>
      <input ref="fileInput" hidden type="file" accept=".kemosika-layout,.zip,.kemosika-style" @change="pick" />
      <p v-if="importError" role="alert" class="studio-error">{{ importError }}</p>
      <div v-else class="studio-info">配置・入力と画像をまとめて読み込みます。<br />スタイルだけを読み込むときは、マイスタイルを開きます。</div>
      <button class="studio-button row" :disabled="importing" @click="reader = {}">
        <StudioIcon name="palette" />スタイルを読み込む<small>マイスタイル</small><StudioIcon name="right" />
      </button>
    </div>
    <template #footer>
      <ElButton text :disabled="importing" @click="emit('import', false)">キャンセル</ElButton>
      <ElButton :disabled="importing" @click="emit('directory')">フォルダーを選択</ElButton>
      <ElButton type="primary" :loading="importing" @click="fileInput?.click()">{{ importError ? "選び直す" : "ファイルを選択" }}</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-if="dialog === 'export' && layout" :icon="upload" title="レイアウトを書き出す"
    :context="layout.name" @cancel="dialog = undefined">
    <div class="studio-group">
      <LayoutSample :layout="layout" class="small-sample" />
      <b>出力サイズ　{{ layout.width }} × {{ layout.height }} px</b>
      <div v-if="compatibleCopy" class="studio-info">飾りを含む形式4で書き出します。旧版で使う場合は、飾りなしのコピーを作ってから書き出してください。元のレイアウトは残ります。</div>
      <div v-else class="studio-info">配置と入力の割り当て、使用中の画像をまとめて書き出します。編集中だけの非表示や選択状態は含めません。</div>
    </div>
    <template #footer>
      <ElButton text @click="dialog = undefined">キャンセル</ElButton>
      <ElButton v-if="compatibleCopy" :disabled="busy"
        @click="emit('create', compatibleCopy, layout.name.slice(0, 9990) + '（飾りなし）')">飾りなしで複製</ElButton>
      <ElButton type="primary" :disabled="busy" @click="dialog = undefined; emit('export')">書き出す</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-if="error" title="書き出せませんでした" @cancel="emit('clearError')">
    <div class="studio-error" role="alert">{{ error }}</div>
    <template #footer><ElButton @click="emit('clearError')">閉じる</ElButton></template>
  </EditorDialog>
  <EditorDialog v-if="dialog === 'check' && layout" :icon="eye" title="配信前の確認" :context="layout.name" @cancel="dialog = undefined">
    <div class="studio-group">
      <LayoutSample :layout="layout" class="small-sample" />
      <button class="studio-button row" @click="copyColor"><StudioIcon name="copyColor" />配信用の背景
        <small role="status">{{ copied ? copied + " をコピーしました" : layout.background.color + " をコピー" }}</small><StudioIcon name="right" />
      </button>
      <div v-if="copyError" class="studio-error" role="alert">{{ copyError }}</div>
      <div class="studio-info"><StudioIcon name="eye" />
        ビジュアライザーのウィンドウを OBS で取り込みます。<br />押したときの文字や縁が消えないか確かめてください。
      </div>
      <div v-if="broadcasting" class="studio-info"><StudioIcon name="resume" />ブラウザ表示を使用中　変更の反映には終了・再開始が必要です。</div>
      <small v-else>ブラウザ表示では背景が透過します。</small>
    </div>
    <template #footer>
      <ElButton text @click="dialog = undefined">キャンセル</ElButton>
      <ElButton type="primary" @click="dialog = undefined; testing = true">入力テスト</ElButton>
    </template>
  </EditorDialog>
  <InputTest v-if="testing && layout" :layout="layout" @close="endTest" @done="endTest" />
</template>

<style scoped lang="scss">
.home {
  display: grid;
  grid-template: 68px minmax(0, 1fr) / clamp(248px, 24vw, 304px) minmax(0, 1fr);
  header { grid-column: 1 / -1; }
  aside { background: white; display: flex; flex-direction: column; gap: 12px; padding: 28px 20px; }
  h1, h2, h3 { margin: 0; }
  h2 { font-size: 20px; }
  h3 { font-size: 14px; color: var(--muted); padding: 20px 0 8px; border-top: 1px solid var(--line); margin-top: 12px; }
  nav { min-height: 0; overflow: auto; scrollbar-width: thin; }
  nav button, .import {
    width: 100%; height: 44px; background: #f5f7fa; margin: 4px 0; font-size: 14px;
    &[aria-current=true] { background: var(--soft); }
  }
  nav button.entry { padding: 0 12px; justify-content: flex-start; scroll-margin-block: 4px; }
  .entry span, h1 { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
  summary { padding: 8px 0; cursor: pointer; color: var(--muted); font-size: 13px; }
  .heading, .actions, .state, .outputs { display: flex; align-items: center; gap: 12px; }
  aside .heading { justify-content: space-between; }
  main { display: grid; grid-template-rows: auto minmax(0, 1fr) auto auto; gap: clamp(16px, 4vh, 40px); padding: clamp(28px, 4vw, 56px); }
  main .heading { min-width: 0; color: var(--muted); white-space: nowrap; }
  h1 { color: var(--ink); font-size: 26px; }
  .state, .outputs { margin-left: auto; }
  .artboard { background: white; border: 1px solid var(--line); border-radius: 16px; min-height: 0; }
  .actions .studio-button:not(.primary) { background: white; &:hover { background: var(--soft); } }
  .actions button, .outputs :deep(.el-button) { min-height: 44px; padding-inline: 24px; font-size: 15px; }
  .outputs :deep(.action-icon) { display: none; }
  .check { justify-self: start; color: var(--accent); padding-left: 0; }
  @media (max-width: 1100px) {
    .actions, .outputs { gap: 8px; }
    .actions button, .outputs :deep(.el-button) { padding-inline: 12px; font-size: 14px; }
  }
}
.small-sample { height: 140px; background-color: var(--paper); }
.editor-dialog .studio-button.drop {
  height: 148px; border: 1px dashed #8aa5d4; flex-direction: column; color: var(--accent);
  &.over { background: var(--soft); }
  small { color: var(--muted); font-weight: 500; }
}
</style>
