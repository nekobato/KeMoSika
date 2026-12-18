<script setup lang="ts">
/** 編集対象に関する操作と、設定を確定するまで保持する下書き。 */
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import type { LayoutData } from "@shared/types";
import { validDimension } from "@/composables/edit/viewport";
import { useStore } from "@/store";
import EditorDialog from "./EditorDialog.vue";
import StudioIcon from "./StudioIcon.vue";
import LayoutSample from "./LayoutSample.vue";
import layers from "@/assets/editor/activeLayers.svg?url";
import gear from "@/assets/editor/activeSettings.svg?url";
import remove from "@/assets/editor/remove.svg?url";
import check from "@/assets/editor/check.svg?url";
import keys from "@/assets/editor/keys.svg?url";

const props = defineProps<{
  layout: LayoutData;
  start: "menu" | "settings" | "shortcuts";
  awaitSave: () => Promise<boolean>;
}>();
const emit = defineEmits<{ close: []; background: []; home: []; save: [] }>();
const store = useStore();
const router = useRouter();
const pages = {
  menu: ["レイアウト", layers], settings: ["レイアウトの設定", gear],
  copy: ["組み込みのコピーを編集", keys], delete: ["レイアウトを削除しますか？", remove],
  shortcuts: ["キー操作", keys], save: ["自動保存", check]
} as const;
const page = ref<keyof typeof pages>(props.start);
const actions = [
  ["移動  /  10 px ずつ移動", "矢印  /  Shift ＋ 矢印"],
  ["コピー  /  貼り付け", "⌘ / Ctrl ＋ C  /  V"],
  ["選択を削除", "Delete  /  Backspace"],
  ["取り消し  /  やり直し", "⌘ / Ctrl ＋ Z  /  Shift ＋ Z"],
  ["数値を確定  /  取り消し", "Enter  /  Esc"]
];
const name = ref(props.layout.name);
const width = ref(String(props.layout.width));
const height = ref(String(props.layout.height));
const valid = computed(() => name.value.trim() && validDimension(width.value, props.layout.width) &&
  validDimension(height.value, props.layout.height));
const busy = ref(false);
const error = ref("");
const id = props.layout.id;
const template = ref(store.builtinLayouts.find(item => item.id === "builtin-ansi-us-104") ?? store.builtinLayouts[0]);
const copyName = ref(template.value.name);
const status = computed(() => ({ saved: "保存済み", saving: "保存中", failed: "未保存・再試行" })[store.saveStatus]);

/** 取消ではレイアウトを変更せず、メニューから開いた画面は一段戻る。 */
const cancel = () => {
  if (busy.value) return;
  if (page.value === props.start) emit("close");
  else {
    page.value = props.start;
    name.value = props.layout.name;
    width.value = String(props.layout.width);
    height.value = String(props.layout.height);
    error.value = "";
  }
};

/** 設定をまとめて1回だけ記録する。 */
const apply = (background = false) => {
  if (!valid.value || id !== store.activeLayout?.id) return;
  store.updateLayout({ ...props.layout, width: Number(width.value), height: Number(height.value), name: name.value.trim() });
  if (background) emit("background");
  emit("close");
};

/** 前の編集を保存し終えてから、作成・削除を実行する。 */
const run = async (operation: "new" | "copy" | "delete") => {
  if (busy.value || store.activeLayout?.id !== id) return;
  busy.value = true;
  try {
    if (!(await props.awaitSave()) || store.activeLayout?.id !== id) return;
    if (operation === "delete") {
      if (await store.deleteLayout(id)) await router.replace({ name: "Index" });
    } else {
      const created = operation === "new"
        ? await store.addLayout()
        : await store.addLayout(template.value, copyName.value.trim());
      await router.push({ name: "Studio", params: { layoutId: created.id } });
    }
  } catch {
    error.value = "変更できませんでした。保存先の空き容量やアクセス権を確認して再度お試しください。";
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <EditorDialog :key="page" :title="pages[page][0]" :icon="pages[page][1]" @cancel="cancel">
    <p v-if="error" class="studio-error" role="alert">{{ error }}</p>
    <div v-if="page === 'menu'" class="menu">
      <button class="studio-button row" @click="page = 'settings'"><StudioIcon name="settings" />
        <strong>{{ layout.name }}</strong><small>{{ layout.width }} × {{ layout.height }} ・ 名前と寸法</small><StudioIcon name="right" /></button>
      <button class="studio-button row" :disabled="busy" @click="run('new')"><StudioIcon name="add" />新しいレイアウト<small>空のキャンバスから</small><StudioIcon name="right" /></button>
      <button class="studio-button row" @click="page = 'copy'"><StudioIcon name="keys" />{{ template.name }}<small>配列のコピーを編集</small><StudioIcon name="right" /></button>
      <button class="studio-button row" @click="page = 'shortcuts'"><StudioIcon name="keys" />キー操作<small>選択と編集</small><StudioIcon name="right" /></button>
      <button class="studio-button row" @click="page = 'save'"><StudioIcon name="autoSave" />自動保存<small>{{ status }}</small><StudioIcon name="right" /></button>
      <button class="studio-button row danger" @click="page = 'delete'"><StudioIcon name="remove" />レイアウトを削除<small>{{ layout.name }}</small><StudioIcon name="right" /></button>
      <div class="rule" />
      <button class="studio-button row" @click="emit('home')"><StudioIcon name="home" />ホームに戻る<small>レイアウトを切り替える</small><StudioIcon name="right" /></button>
    </div>
    <form v-else-if="page === 'settings'" id="layout-form" class="studio-group" @submit.prevent="apply()">
      <b>レイアウト名</b>
      <div class="studio-field"><input v-model="name" aria-label="レイアウト名" maxlength="10000" required /></div>
      <div class="studio-split">
        <label class="studio-field"><span>幅</span><input v-model="width" inputmode="numeric" aria-label="キャンバスの幅"
          :aria-invalid="!validDimension(width, layout.width)" /></label>
        <label class="studio-field"><span>高さ</span><input v-model="height" inputmode="numeric" aria-label="キャンバスの高さ"
          :aria-invalid="!validDimension(height, layout.height)" /></label>
      </div>
      <div :class="{ 'studio-error': !valid }" class="hint">幅・高さは 40 ～ 4096 px で指定します。</div>
      <div class="studio-info"><StudioIcon name="move" />小さくすると範囲外の部分は配信に映りません。<br />レイヤー一覧から選び直して、位置を調整できます。</div>
      <button type="button" class="studio-button row" :disabled="!valid" @click="apply(true)">
        <StudioIcon name="background" />配信用の背景<small>{{ layout.background.color }}</small><StudioIcon name="right" />
      </button>
    </form>
    <div v-else-if="page === 'copy'" class="studio-group">
      <label class="studio-field"><span>組み込み</span>
        <select v-model="template" @change="copyName = template.name">
          <option v-for="source in store.builtinLayouts" :key="source.id" :value="source">{{ source.name }}</option>
        </select>
      </label>
      <LayoutSample class="menu-sample" :layout="template" surface="white" />
      <label class="studio-field"><span>コピーの名前</span><input v-model="copyName" maxlength="10000" /></label>
    </div>
    <div v-else-if="page === 'delete'" class="studio-group">
      <strong>{{ layout.name }}</strong>
      <LayoutSample :layout="layout" class="menu-sample" surface="white" />
      <div class="studio-info">レイアウト全体が削除されます。この操作は取り消せません。<br />ライブラリに保存した画像は残ります。</div>
    </div>
    <div v-else-if="page === 'save'" class="studio-group">
      <strong>{{ layout.name }}　{{ status }}</strong>
      <div class="studio-info">入力やドラッグの確定後に、自動的に保存します。</div>
      <button v-if="store.saveStatus === 'failed'" class="studio-button row" @click="emit('save')">保存先に書き込めないとき<small>再試行する</small></button>
    </div>
    <div v-else class="studio-group">
      <div v-for="row in actions" :key="row[0]" class="shortcut"><b>{{ row[0] }}</b>{{ row[1] }}</div>
      <div class="studio-info">文字や数値を編集中は、編集中の欄だけがキー入力を受け取ります。</div>
    </div>
    <template v-if="page !== 'menu'" #footer>
      <ElButton text :disabled="busy" @click="cancel">{{ ['save', 'shortcuts'].includes(page) ? '閉じる' : 'キャンセル' }}</ElButton>
      <ElButton v-if="page === 'settings'" type="primary" native-type="submit" form="layout-form" :disabled="!valid">決定</ElButton>
      <ElButton v-if="page === 'delete'" type="danger" :loading="busy" @click="run('delete')">削除する</ElButton>
      <ElButton v-if="page === 'copy'" type="primary" :disabled="!copyName.trim()" :loading="busy" @click="run('copy')">コピーして編集</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.menu { display: grid; gap: 8px; padding-bottom: 24px; }
.rule { height: 1px; background: var(--line); }
.menu strong, .menu small { white-space: nowrap; max-width: 50%; overflow: hidden; text-overflow: ellipsis; }
strong { overflow-wrap: anywhere; }
.hint { text-align: center; }
.menu-sample { height: 140px; }
.shortcut { display: flex; justify-content: space-between; padding: 12px; background: var(--paper); border-radius: 8px; }
</style>
