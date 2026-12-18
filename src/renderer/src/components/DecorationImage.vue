<script setup lang="ts">
/** 入力を持たない画像。編集、プレビュー、配信のすべてで同じ配置と透過を使う。 */
import type { DecorationData } from "@shared/types";
import { useDisplayImage } from "@/composables/visualizer/useDisplayImage";

defineProps<{ item: Omit<DecorationData, "name" | "id"> }>();
const source = useDisplayImage();
</script>

<template>
  <img class="decoration" alt="" draggable="false" :src="source(item.image)"
    :style="{
      left: item.x + 'px', top: item.y + 'px', width: item.width + 'px',
      height: item.height + 'px', transform: 'rotate(' + item.rotation + 'deg)'
    }" />
</template>

<style scoped lang="scss">
.decoration { display: block; position: absolute; user-select: none; object-fit: fill; }
</style>
