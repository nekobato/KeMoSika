<script setup lang="ts">
/** 同梱の編集用アイコンを元の寸法で表示する。 */
import { computed } from "vue";

const props = defineProps<{ name: string }>();
const icons = import.meta.glob<string>("../../../assets/editor/*.svg", {
  eager: true, query: "?url", import: "default"
});
const src = computed(() => icons[`../../../assets/editor/${props.name}.svg`]);
</script>

<template>
  <img class="studio-icon" :src="src" alt="" draggable="false" aria-hidden="true" />
</template>

<style scoped lang="scss">
.studio-icon { display: block; pointer-events: none; flex: none; }
</style>
