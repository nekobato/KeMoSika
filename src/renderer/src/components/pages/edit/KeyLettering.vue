<script setup lang="ts">
/** 文字の表示とフォント。一覧を取得できなくても既存の指定と手入力を使える。 */
import { computed, ref } from "vue";
import type { KeyboardKeyData, KeyboardKeyTextData } from "@shared/types";
import { itemName } from "@/composables/edit/selection";
import pen from "@/assets/editor/font.svg?url";
import EditorDialog from "./EditorDialog.vue";
import ItemThumbnail from "./ItemThumbnail.vue";
import LabelFields from "./LabelFields.vue";
import TextColor from "./TextColor.vue";

const props = defineProps<{ item: KeyboardKeyData }>();
const emit = defineEmits<{ change: [item: KeyboardKeyData]; preview: [item: KeyboardKeyData] }>();
const draft = ref<KeyboardKeyTextData>();
const fonts = ref<string[]>([]);
const loading = ref(false);
const failed = ref(false);
const sample = computed(() => ({ ...props.item, text: draft.value }));

/** 文字がない従来データや修飾時の設定を上書きしない。 */
const update = (patch: Partial<KeyboardKeyTextData>, preview = false) => {
  if (!props.item.text) return;
  const next = { ...props.item, text: { ...props.item.text, ...patch } };
  if (preview) emit("preview", next);
  else emit("change", next);
};

/** 画面を開いた時だけフォント名を集める。 */
const showFonts = async () => {
  if (!props.item.text) return;
  draft.value = { ...props.item.text };
  if (loading.value || fonts.value.length) return;
  loading.value = true;
  failed.value = false;
  try {
    fonts.value = await window.kemosikaApi.listFonts();
    failed.value = !fonts.value.length;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
};

/** ダイアログ内の変更はプレビュー専用の複製に適用する。 */
const stage = (patch: Partial<KeyboardKeyTextData>) => {
  if (draft.value) Object.assign(draft.value, patch);
};

/** 一時変更を一度だけ記録する。 */
const apply = () => {
  if (draft.value) update({ ...draft.value, font: draft.value.font?.trim() ?? "" });
  draft.value = undefined;
};
</script>

<template>
  <template v-if="item.text">
    <div class="toggle">
      <span>文字を表示</span>
      <div class="studio-switch">
        <button :aria-pressed="!item.text.isVisible" @click="update({ isVisible: false })">オフ</button>
        <button :aria-pressed="item.text.isVisible" @click="update({ isVisible: true })">オン</button>
      </div>
    </div>
    <LabelFields v-if="item.text.isVisible" :text="item.text" @preview="update($event, true)" @change="update">
      <template #font>
        <button class="studio-button framed font" aria-label="文字とフォント" :title="item.text.font" @click="showFonts">
          <span>{{ item.text.font || "標準フォント" }}</span>
        </button>
      </template>
      <TextColor :targets="[item]" @change="update({ color: $event })" />
    </LabelFields>
    <EditorDialog v-if="draft" :icon="pen" :context="itemName(item)" :title="failed ? 'フォントを入力' : '文字とフォント'" @cancel="draft = undefined">
      <div class="studio-group">
        <div class="studio-info sample"><ItemThumbnail :size="80" :item="sample" /></div>
        <div v-if="failed" class="studio-info" role="alert">フォント一覧を取得できませんでした。<br />インストール済みのフォント名を入力できます。</div>
        <LabelFields :text="draft" @change="stage" @preview="stage">
          <template #font>
            <label v-if="failed" class="studio-field"><span>フォント名</span><input v-model="draft.font" aria-label="フォント名" /></label>
            <ElSelect v-else :model-value="draft.font" aria-label="フォントを検索" filterable allow-create clearable default-first-option
              placeholder="フォント名を入力" :loading="loading" popper-class="studio-popover" @update:model-value="stage({ font: $event ?? '' })">
              <ElOption v-for="font in fonts" :key="font" :label="font" :value="font" />
            </ElSelect>
          </template>
          <div class="studio-split">
            <button class="studio-button framed" @click="draft.font = ''">指定を解除</button>
            <TextColor :targets="[sample]" compact @change="stage({ color: $event })" />
          </div>
        </LabelFields>
      </div>
      <template #footer>
        <ElButton text @click="draft = undefined">戻る</ElButton>
        <ElButton type="primary" @click="apply">決定</ElButton>
      </template>
    </EditorDialog>
  </template>
  <div v-else class="studio-info">このキーには文字がありません。</div>
</template>

<style scoped lang="scss">
.toggle { display: flex; justify-content: space-between; align-items: center; color: var(--muted); }
.toggle button { width: 64px; }
.font { min-width: 0; justify-content: start; padding: 0 12px; }
.font span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sample { justify-content: center; }
</style>
