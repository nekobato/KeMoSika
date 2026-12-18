<script lang="ts" setup>
import { usePreferredColorScheme, useStorage } from "@vueuse/core";
import { computed, onBeforeMount, onMounted, ref } from "vue";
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

/** 編集対象の解決に先立って読み込み、以後は保存待ちのデータを上書きしない。 */
onBeforeMount(async () => {
  await router.isReady();
  await store.init();
  if (!store.layouts.length && !previewEditor.value && router.currentRoute.value.name === "Index") {
    await store.addLayout();
  }
  ready.value = true;
});

// 表示専用ウィンドウは開始するたびに最新の保存内容を取得する。
router.beforeResolve(async to => {
  if (ready.value && to.name === "VisualizerId") await store.init();
});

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
