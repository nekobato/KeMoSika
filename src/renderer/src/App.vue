<script lang="ts" setup>
import { usePreferredColorScheme, useStorage } from "@vueuse/core";
import { computed, onBeforeMount, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterView, useRouter } from "vue-router";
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
  await store.init();
  if (!store.layouts.length && !previewEditor.value && router.currentRoute.value.name === "Index") {
    await store.addLayout();
  }
  ready.value = true;
});

onBeforeUnmount(() => { for (const stop of subscriptions) stop(); });

onMounted(() => {
  window.removeLoading();
});
</script>

<template>
  <div class="theme" :class="[theme]">
    <RouterView v-if="ready" :key="$route.path" />
  </div>
</template>

<style lang="scss" scoped>
.theme {
  display: contents;
}
</style>
