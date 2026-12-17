<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { NineSliceInsets } from "@shared/types";
import { useDisplayImage } from "../composables/visualizer/useDisplayImage";
import { createNineSliceStyle, type ImageDimensions } from "@shared/keyAppearance";

const { imageId = "", isDown = false, nineSlice } = defineProps<{
  imageId?: string;
  isDown?: boolean;
  nineSlice?: NineSliceInsets;
}>();

const resolveImage = useDisplayImage();
const dimensions = ref<ImageDimensions>();
watch(() => imageId, () => { dimensions.value = undefined; });
const sliced = computed(() => !!nineSlice && !!dimensions.value);
const surfaceStyle = computed(() => nineSlice && dimensions.value
  ? createNineSliceStyle(imageId, nineSlice, dimensions.value, resolveImage)
  : {});

const onLoad = (event: Event): void => {
  const image = event.target as HTMLImageElement;
  if (image.naturalWidth && image.naturalHeight) {
    dimensions.value = { width: image.naturalWidth, height: image.naturalHeight };
  }
};
</script>

<template>
  <span
    class="surface"
    :class="{ 'is-standard': !imageId, 'is-pressed': isDown, 'is-sliced': sliced }"
    :style="surfaceStyle"
    aria-hidden="true"
  >
    <img
      v-if="imageId"
      class="image"
      :class="{ 'is-measuring': sliced }"
      :src="resolveImage(imageId)"
      alt=""
      @load="onLoad"
      @error="dimensions = undefined"
    />
  </span>
</template>

<style scoped lang="scss">
.surface {
  position: absolute;
  inset: 0;
  display: block;
  pointer-events: none;

  &.is-standard {
    background: #2f3336;
    border: 1px solid rgb(255 255 255 / 10%);
    border-radius: 12px;

    &.is-pressed { background: #71d4fe; }
  }

  &.is-sliced {
    border: 0 solid transparent;
  }
}

.image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;

  &.is-measuring { visibility: hidden; }
}
</style>
