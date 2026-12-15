<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { KeyboardKeyData } from "@shared/types";
import { resolveKeyboardKeyCharacter } from "@/utils/keyText";
import { resolveKeySurface } from "@shared/keyAppearance";
import { fitLabel } from "@/composables/edit/geometry";
import KeyboardKeySurface from "./KeyboardKeySurface.vue";

const props = withDefaults(
  defineProps<{
    keyData: KeyboardKeyData;
    isDown?: boolean;
    shiftPressed?: boolean;
    capsLockActive?: boolean;
  }>(),
  {
    isDown: false,
    shiftPressed: false,
    capsLockActive: false
  }
);

const buttonStyle = computed(() => {
  return {
    left: `${props.keyData.x}px`,
    top: `${props.keyData.y}px`,
    height: `${props.keyData.height}px`,
    width: `${props.keyData.width}px`,
    transform: `rotate(${props.keyData.rotation}deg)`
  };
});

// Keep both images loaded so a press never briefly stretches a nine-slice skin.
const normalSurface = computed(() => resolveKeySurface(props.keyData, false));
const pressedSurface = computed(() => resolveKeySurface(props.keyData, true));

/** 実際のフォントと表示文字で測り、指定サイズは変更しない。 */
const label = ref<HTMLElement>();
const naturalSize = ref({ width: 0, height: 0 });
watch(label, (element, _, onCleanup) => {
  if (!element) return;
  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    naturalSize.value = { width, height };
  });
  observer.observe(element);
  onCleanup(() => observer.disconnect());
});

const textStyle = computed(() => {
  if (!props.keyData.text) {
    return {};
  }

  const textColor = props.keyData.text.color;
  const isDefaultPressedText = props.isDown && !pressedSurface.value.imageId &&
    textColor.trim().toLowerCase() === "#71d4fe";
  const style: Record<string, string> = {
    left: `${props.keyData.text.x}px`,
    top: `${props.keyData.text.y}px`,
    transform: `scale(${fitLabel(props.keyData.width, props.keyData.height, naturalSize.value.width, naturalSize.value.height)})`,
    fontSize: `${props.keyData.text.size}px`,
    color: isDefaultPressedText ? "#17252d" : textColor
  };

  const fontFamily = props.keyData.text.font?.trim();
  if (fontFamily) {
    style.fontFamily = fontFamily;
  }

  return style;
});

const displayCharacter = computed(() => {
  if (!props.keyData.text) return "";

  return resolveKeyboardKeyCharacter(props.keyData.text, {
    shiftPressed: props.shiftPressed,
    capsLockActive: props.capsLockActive
  });
});

</script>

<template>
  <button
    class="key"
    :style="buttonStyle"
  >
    <KeyboardKeySurface
      :class="{ 'is-hidden': props.isDown }"
      :image-id="normalSurface.imageId"
      :nine-slice="normalSurface.nineSlice"
    />
    <KeyboardKeySurface
      :class="{ 'is-hidden': !props.isDown }"
      :image-id="pressedSurface.imageId"
      :nine-slice="pressedSurface.nineSlice"
      :is-down="true"
    />
    <span
      ref="label" class="text"
      v-show="props.keyData.text?.isVisible"
      :style="textStyle"
      >{{ displayCharacter }}</span
    >
  </button>
</template>

<style scoped>
.key {
  background-color: transparent;
  position: absolute;
  display: inline-flex;
  justify-content: center;
  align-items: center;
  width: 64px;
  height: 64px;
  text-align: center;
  border: none;
  padding: 0;
}

.text {
  display: inline-flex;
  position: relative;
  flex: none;
  white-space: nowrap;
  line-height: 1.2;
  pointer-events: none;
  z-index: 1;
}

.is-hidden { visibility: hidden; }
</style>
