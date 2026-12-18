<script setup lang="ts">
/** ホームとエディタで同じ入口を使い、レイアウトを誤って選んだときは正しい画面に案内する。 */
import { ref, shallowRef } from "vue";
import type { StyleRegistration } from "@shared/app-api";
import { maxStyleBytes, styleExtension, type KeyStyle } from "@shared/keyStyles";
import { useStore } from "@/store";
import EditorDialog from "./EditorDialog.vue";
import StyleNameDialog from "./StyleNameDialog.vue";
import StudioIcon from "./StudioIcon.vue";
import download from "@/assets/editor/download.svg?url";

const props = defineProps<{ home?: boolean; initial?: File }>();
const emit = defineEmits<{ cancel: []; saved: [style: KeyStyle]; layouts: [] }>();
const store = useStore();
const picker = ref<HTMLInputElement>();
const busy = ref(false);
const error = ref("");
const file = shallowRef<File | undefined>(props.initial);
const collision = shallowRef<Extract<StyleRegistration, { kind: "conflict" }>>();
const styles = shallowRef<KeyStyle[]>([]);
const wrong = ref(false);

/** 読込と登録は main にまとめ、キャンセル時には元のレイアウトを再ロードしない。 */
const read = async (selected?: File, name?: string) => {
  if (busy.value || !selected) return;
  file.value = selected;
  error.value = "";
  wrong.value = !selected.name.toLowerCase().endsWith(styleExtension);
  if (wrong.value) {
    error.value = "このファイルにはスタイル情報がありません。レイアウト全体はホームから読み込めます。";
    return;
  }
  if (selected.size > maxStyleBytes || !selected.size) {
    error.value = "ファイルサイズを確認して、書き出したスタイルを選び直してください。";
    return;
  }
  busy.value = true;
  try {
    const buffer = await selected.arrayBuffer();
    const result = await window.kemosikaApi.importStyle({ buffer, fileName: selected.name, name });
    if (result.kind === "conflict") {
      styles.value = await window.kemosikaApi.listStyles();
      collision.value = result;
      return;
    }
    store.images = result.images;
    emit("saved", result.style);
  } catch (cause) {
    wrong.value = cause instanceof Error && cause.message.includes("レイアウト全体");
    error.value = wrong.value ? "レイアウト全体はホームから読み込めます。" :
      "画像が不足しているか、ファイルが壊れている可能性があります。保存先を確認し、スタイルを書き出し直してください。";
  } finally {
    busy.value = false;
  }
};

/** 同じファイルで再試行できるようにする。 */
const pick = () => {
  const selected = picker.value?.files?.[0];
  if (picker.value) picker.value.value = "";
  void read(selected);
};

/** 画像の組み合わせを間違えないように、スタイルは1件ずつ受け取る。 */
const drop = (event: DragEvent) => {
  const files = event.dataTransfer?.files;
  if (files?.length === 1) void read(files[0]);
  else error.value = "スタイルファイルを1つだけ選んでください。";
};
</script>

<template>
  <StyleNameDialog v-if="collision" :style-data="collision.style" :preview="collision.preview" :styles="styles" :busy="busy"
    :error="error" @cancel="emit('cancel')" @save="read(file,$event)" />
  <EditorDialog v-else :title="error ? 'スタイルを読み込めません' : 'スタイルを読み込む'" :busy="busy" :icon="download"
    context="マイスタイル" @cancel="emit('cancel')">
    <input hidden type="file" accept=".kemosika-style,.kemosika-layout,.zip" ref="picker" @change="pick" />
    <div class="studio-group">
      <p v-if="error" class="studio-error" role="alert">{{ error }}</p>
      <button class="studio-button row" :disabled="busy" @click="picker?.click()" @dragover.prevent @drop.prevent="drop">
        <StudioIcon name="folder" />{{ file?.name || 'スタイルをここにドロップ' }}
        <small>{{ wrong ? 'レイアウト' : '.kemosika-style' }}</small>
      </button>
      <button v-if="wrong" class="studio-button row" @click="emit('layouts')">
        <StudioIcon name="home" />{{ home ? 'レイアウトの読み込みへ' : 'ホームへ' }}<small>レイアウトを読み込む</small><StudioIcon name="right" />
      </button>
      <div v-else class="studio-info">通常・押下の画像と四辺、文字色を登録します。今のキーは変わりません。</div>
    </div>
    <template #footer>
      <ElButton text :disabled="busy" @click="emit('cancel')">キャンセル</ElButton>
      <ElButton v-if="initial && !error" type="primary" :loading="busy" @click="read(initial)">マイスタイルに読み込む</ElButton>
      <ElButton v-else type="primary" :loading="busy" @click="picker?.click()">{{ error ? "選び直す" : "ファイルを選択" }}</ElButton>
    </template>
  </EditorDialog>
</template>
