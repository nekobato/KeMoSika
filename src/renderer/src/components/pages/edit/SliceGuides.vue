<script setup lang="ts">
/** 原画像に重ねる伸縮境界。キーボードとポインターで同じ元画像の1px単位を使う。 */
import { computed, ref } from "vue";
import type { NineSliceInsets } from "@shared/types";
import { draggedInset, insetLimit, type ImageDimensions } from "@shared/keyAppearance";
import { usePointerDrag } from "@/composables/edit/usePointerDrag";
import { useDisplayImage } from "@/composables/visualizer/useDisplayImage";

type Side = keyof NineSliceInsets;
const props = defineProps<{ imageId: string; edges?: NineSliceInsets; enabled: boolean; large?: boolean }>();
const emit = defineEmits<{ ready: [dimensions: ImageDimensions]; error: []; adjust: [side: Side, value: number] }>();
const source = useDisplayImage();
const dimensions = ref<ImageDimensions>();
const original = ref<HTMLDivElement>();
const dragging = ref<Side>();
const drag = usePointerDrag();
const fields = [["top", "上"], ["right", "右"], ["bottom", "下"], ["left", "左"]] as const;
const frame = computed(() => {
  const size = dimensions.value;
  if (!size || !props.edges) return {};
  const { width, height } = size;
  const zoom = (props.large ? 280 : 164) / Math.max(width, height);
  return {
    width: width * zoom + "px", height: height * zoom + "px",
    "--top": props.edges.top / height * 100 + "%", "--bottom": props.edges.bottom / height * 100 + "%",
    "--left": props.edges.left / width * 100 + "%", "--right": props.edges.right / width * 100 + "%"
  };
});

/** ガイドを縮尺に合わせ、画像の寸法を数値欄と共有する。 */
const load = (event: Event) => {
  const { naturalWidth: width, naturalHeight: height } = event.target as HTMLImageElement;
  if (!width || !height) return emit("error");
  dimensions.value = { width, height };
  emit("ready", dimensions.value);
};

/** ドラッグ開始点の値を一時保持し、Escや失焦時に戻す。 */
const begin = (side: Side, event: PointerEvent) => {
  const bounds = original.value?.getBoundingClientRect();
  const image = dimensions.value;
  if (!props.edges || !bounds || !image) return;
  const start = { ...props.edges };
  let applied = false;
  drag.start(event, {
    move(position) {
      dragging.value = side;
      emit("adjust", side, draggedInset(image, bounds, start, side, position.clientX - event.clientX, position.clientY - event.clientY));
    },
    finish() { applied = true; },
    cancel() {
      dragging.value = undefined;
      if (!applied) emit("adjust", side, start[side]);
    }
  });
};

/** 読み上げ上のスライダーの値に合わせ、右・上で増加、左・下で減少する。 */
const change = (side: Side, event: KeyboardEvent) => {
  if (!props.edges || !dimensions.value) return;
  let value = props.edges[side];
  if (event.key === "ArrowRight" || event.key === "ArrowUp") value++;
  else if (event.key === "ArrowLeft" || event.key === "ArrowDown") value--;
  else if (event.key === "Home") value = 0;
  else if (event.key === "End") value = insetLimit(dimensions.value, props.edges, side);
  else return;
  event.preventDefault();
  emit("adjust", side, value);
};
</script>

<template>
  <div class="guide-area" :class="{ large }">
    <div class="source" ref="original" :style="frame">
      <img :src="source(imageId)" alt="元の画像" draggable="false" @load="load" @error="emit('error')" />
      <template v-if="enabled && dimensions && edges">
        <span class="middle" />
        <button v-for="[side, title] in fields" :key="side" type="button" role="slider" :class="[side, { active: dragging === side }]"
          :aria-label="title + '辺を調整'" :aria-valuenow="edges[side]" aria-valuemin="0"
          :aria-valuemax="insetLimit(dimensions, edges, side)" :aria-valuetext="edges[side] + ' px'"
          :aria-orientation="side === 'top' || side === 'bottom' ? 'vertical' : 'horizontal'"
          @keydown.stop="change(side, $event)" @pointerdown="begin(side, $event)">
          <i /><span v-if="dragging === side">{{ title }} {{ edges[side] }} px</span>
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
.guide-area {
  width: 100%; min-height: 204px; display: grid; place-items: center; border-radius: 8px;
  background: repeating-conic-gradient(#ebf0f6 0 25%, white 0 50%) 0/20px 20px;
  &.large { min-height: 340px; }
}
.source {
  position: relative; width: 164px; height: 164px;
  img { width: 100%; height: 100%; display: block; pointer-events: none; }
  .middle { position: absolute; inset: var(--top) var(--right) var(--bottom) var(--left); background: #2856d520; }
  button {
    position: absolute; padding: 0; border: 0; touch-action: none; background: transparent; color: var(--accent);
    i { display: block; position: absolute; background: currentColor; box-shadow: 0 0 1px white; }
    i::before, i::after {
      position: absolute; display: block; content: ""; width: 12px; height: 12px; box-sizing: border-box;
      border-radius: 50%; border: 2px solid currentColor; background: white;
    }
    &:hover, &:focus-visible, &.active { color: #153781; z-index: 3; }
    &.active span { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); border-radius: 6px;
      padding: 4px 8px; white-space: nowrap; color: white; background: var(--accent); pointer-events: none; }
  }
  .top, .bottom {
    left: -16px; right: -16px; cursor: ns-resize; height: 24px;
    i { height: 1px; inset: 50% 0 auto; }
    i::before { top: -6px; left: -4px; } i::after { top: -6px; right: -4px; }
  }
  .left, .right {
    top: -16px; bottom: -16px; cursor: ew-resize; width: 24px;
    i { width: 1px; inset: 0 auto 0 50%; }
    i::before { left: -6px; top: -4px; } i::after { left: -6px; bottom: -4px; }
  }
  .top { top: calc(var(--top) - 12px); } .bottom { bottom: calc(var(--bottom) - 12px); }
  .left { left: calc(var(--left) - 12px); } .right { right: calc(var(--right) - 12px); }
}
</style>
