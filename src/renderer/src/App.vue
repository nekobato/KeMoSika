<script lang="ts" setup>
/** ウィンドウごとの初期化と、設定ファイルを変更せずに再読込できる起動画面。 */
import { usePreferredColorScheme, useStorage } from "@vueuse/core";
import { computed, onBeforeMount, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterView, useRouter } from "vue-router";
import { storageMessage } from "@shared/storageAdvice";
import { useStore } from "./store";

const previewEditor = useStorage("editor-preview", false);
const savedTheme = useStorage("theme", undefined);
const preferredColor = usePreferredColorScheme();

const theme = computed(() => {
  return savedTheme.value || preferredColor.value;
});

const router = useRouter();

const store = useStore();

const ready = ref(false);
const subscriptions: (() => void)[] = [];
const loadError = ref("");
const loading = ref(false);

/** 読み取りに失敗した設定を空のレイアウトで置き換えない。 */
const loadEditor = async (): Promise<void> => {
  if (loading.value) return;
  loading.value = true;
  try {
    await store.init();
    if (!store.layouts.length && !previewEditor.value && router.currentRoute.value.name === "Index") {
      await store.addLayout();
    }
    ready.value = true;
  } catch (error) {
    loadError.value = storageMessage(error) ?? "設定を開けません。保存先へのアクセス権とバックアップを確認してください。";
  } finally {
    loading.value = false;
  }
};

/** 編集対象の解決に先立って読み込み、以後は保存待ちのデータを上書きしない。 */
onBeforeMount(async () => {
  await router.isReady();
  if (router.currentRoute.value.name === "VisualizerHome") {
    // 別窓の存続中に1度だけ登録する。同じ URL に再入場した場合にも最新の保存値を使う。
    subscriptions.push(window.kemosikaApi.onVisualizerStart(({ layoutId, layout }) => {
      store.displaySaved(layout);
      void router.replace({ name: "VisualizerId", params: { layoutId } });
    }));
    subscriptions.push(window.kemosikaApi.onVisualizerLayout(store.displaySaved));
    ready.value = true;
    return;
  }
  await loadEditor();
});

onBeforeUnmount(() => { for (const stop of subscriptions) stop(); });

onMounted(() => {
  window.removeLoading();
});
</script>

<template>
  <div class="theme" :class="[theme]">
    <RouterView v-if="ready" :key="$route.path" />
    <main v-else-if="loadError" class="studio recovery">
      <h1>レイアウトを読み込めませんでした</h1>
      <p role="alert">{{ loadError }}</p>
      <ElButton type="primary" autofocus :loading="loading" @click="loadEditor">再試行</ElButton>
    </main>
  </div>
</template>

<style lang="scss" scoped>
.recovery {
  display: grid;
  place-content: center;
  gap: 16px;
  height: 100%;
  padding: 32px;
  background: var(--paper);
  color: var(--ink);
  h1 { font-size: 20px; }
  p { max-width: 480px; line-height: 1.75; }
  button { justify-self: start; }
}
.theme {
  display: contents;
}
</style>
