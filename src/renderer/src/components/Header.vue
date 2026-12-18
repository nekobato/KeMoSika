<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const props = withDefaults(defineProps<{ showHome?: boolean }>(), { showHome: true });

const canBack = computed(() => {
  return props.showHome !== false && router.currentRoute.value.path !== "/";
});

/** 編集していたレイアウトを選んだ状態でホームへ戻る。 */
const backHome = () => {
  const { layoutId } = router.currentRoute.value.params;
  void router.push({ name: "Index", query: layoutId ? { layoutId } : {} });
};
</script>

<template>
  <div class="window-header">
    <ElButton
      v-if="canBack"
      class="nn-button exit"
      text
      @click="backHome"
      aria-label="ホーム"
    >
      ホーム
    </ElButton>
    <slot />
  </div>
</template>

<style lang="scss" scoped>
.window-header {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  overflow: hidden;
  background-color: var(--color-grey-800);
  -webkit-app-region: drag;
  width: 100%;
  height: 100%;
}
.nn-button {
  width: 80px;
  height: 24px;
  min-height: auto;
  -webkit-app-region: no-drag;
  &.exit {
    margin: auto auto auto 80px;
  }
}
</style>
