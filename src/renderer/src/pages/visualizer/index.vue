<script setup lang="ts">
/** 開始通知は別窓のルートコンポーネントが受け取る。 */
import { Icon } from "@iconify/vue";
</script>

<template>
  <div class="visualizer-home">
    <Icon class="icon" icon="mingcute:keyboard-line" width="24" height="24" />
  </div>
</template>

<style scoped>
.visualizer-home {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  background: #272b2c;
}

.icon {
  color: var(--color-grey-50);
}
</style>
