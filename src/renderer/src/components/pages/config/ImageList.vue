<script setup lang="ts">
import { computed, ref } from "vue";
import { showErrorMessage } from "@/services/message";
import type { LayoutItemImage } from "@shared/types";
import type {
  ImageSelectionPayload,
  ImageSelectionTarget,
} from "@/types/app";

const props = defineProps<{
  images: LayoutItemImage[];
  target?: ImageSelectionTarget;
}>();

const emit = defineEmits<{
  select: [payload: ImageSelectionPayload];
  update: [];
}>();

const isDragOver = ref(false);
const isSelectable = computed(() => Boolean(props.target));

const saveImage = async (file: File) => {
  try {
    const buffer = await file.arrayBuffer();
    await window.kemosikaApi.saveImageBuffer({ buffer });
    emit("update");
  } catch (error) {
    showErrorMessage({
      title: "画像のアップロードに失敗しました",
      detail: error instanceof Error ? error.message : "PNG、JPEG または SVG を選択してください。",
    });
  }
};

const onDragOver = (_: DragEvent) => {
  isDragOver.value = true;
};

const onDrop = async (e: DragEvent) => {
  isDragOver.value = false;
  const file = e.dataTransfer?.files[0];
  if (file) {
    await saveImage(file);
  }
};

const onDragLeave = (_: DragEvent) => {
  isDragOver.value = false;
};

const selectImage = (imageId: string) => {
  if (!props.target) return;

  emit("select", {
    target: props.target,
    imageId,
  });
};
</script>

<template>
  <div
    class="image-list"
    :class="{ 'is-dragover': isDragOver }"
    @dragover.prevent="onDragOver"
    @drop.prevent="onDrop"
    @dragleave.prevent="onDragLeave"
  >
    <button
      class="image-list-item"
      :class="{ 'is-selectable': isSelectable }"
      v-for="image in props.images"
      :key="image.id"
      type="button"
      :disabled="!isSelectable"
      :aria-label="isSelectable ? `${image.fileName}を選択` : undefined"
      @click="selectImage(image.id)"
    >
      <img
        class="image"
        :alt="image.fileName"
        :src="`media://images/${image.fileName}`"
      />
    </button>
  </div>
</template>

<style lang="scss" scoped>
.image-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 16px;
  width: 100%;
  min-height: 128px;
  padding: 0;
  background: transparent;
  border-radius: 8px;

  &.is-dragover {
    background-color: rgba(103, 199, 217, 0.12);
  }

  .image-list-item {
    aspect-ratio: 1;
    padding: 14px;
    color: inherit;
    background: #34373b;
    border: 1px solid transparent;
    border-radius: 6px;

    &:disabled {
      opacity: 1;
    }

    &.is-selectable {
      cursor: pointer;

      &:hover,
      &:focus-visible {
        border-color: var(--kmsk-accent);
      }

      &:focus-visible {
        outline: 2px solid var(--kmsk-accent);
        outline-offset: 2px;
      }
    }

    .image {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
}
</style>
