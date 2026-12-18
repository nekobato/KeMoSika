<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { readNumber, wrapRotation } from "@/composables/edit/geometry";

/** 数値の編集中は文字列を保持し、確定時だけ履歴と保存を更新する。 */
const props = defineProps<{
  id?: string;
  label: string;
  prefix?: string;
  suffix?: string;
  value: number;
  min: number;
  max: number;
  precision?: number;
  angle?: boolean;
}>();
const emit = defineEmits<{ change: [value: number]; preview: [value: number] }>();
const draft = ref<string>();
const drag = ref<{ id: number; x: number; start: number }>();
let tracking: AbortController | undefined;
let pressedLabel = false;
const displayed = computed(() => draft.value ?? String(props.value));

/** 初回クリックでは全桁を選び、2回目からは任意の桁を編集できる。 */
const onFieldPress = (event: PointerEvent): void => {
  const target = event.target;
  pressedLabel = target instanceof Element && !!target.closest(".number-label");
  if (!(target instanceof HTMLInputElement) || target === document.activeElement || event.button !== 0) return;
  event.preventDefault();
  target.focus();
  target.select();
};

/** ラベル操作後に入力へフォーカスが移って Undo が奪われるのを防ぐ。 */
const onFieldClick = (event: MouseEvent): void => {
  if (pressedLabel) event.stopPropagation();
  pressedLabel = false;
};

/** ステップ操作と横ドラッグでは回転の境界を越えられる。 */
const stepValue = (n: number): number => props.angle
  ? wrapRotation(n)
  : Math.min(props.max, Math.max(props.min, n));

/** 入力欄を描き直す前に、ユーザーが実際に入力した値を確定する。 */
const commit = (): void => {
  if (drag.value || draft.value === undefined) return;
  const n = readNumber(draft.value, props.min, props.max, props.precision);
  draft.value = undefined;
  if (n !== undefined && n !== props.value) emit("change", n);
};

/**
 * 上下キーは同じ編集の中で加減算し、Esc で一括して取り消す。
 * IME が Enter の押下を処理した場合は変換確定後のキー解放で確定する。
 */
const onKey = (event: KeyboardEvent): void => {
  // 変換や数値の取消を、背後のダイアログを閉じる操作と重ねない。
  if (event.key === "Escape" && (event.isComposing || draft.value !== undefined)) event.stopPropagation();
  if (event.isComposing || drag.value) return;
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (event.key === "Escape" || event.key === "Enter") {
    event.preventDefault();
    if (event.key === "Escape" && draft.value !== undefined) {
      draft.value = undefined;
      if (input.closest("[role='dialog']")) return;
    }
    input.blur();
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    const base = readNumber(displayed.value, props.min, props.max, props.precision) ?? props.value;
    const step = event.shiftKey ? 10 : 1;
    draft.value = String(stepValue(base + (event.key === "ArrowUp" ? step : -step)));
  }
};

/** ポインターを放すまでプレビューと保存を分離する。 */
const finishDrag = (cancel: boolean): void => {
  const state = drag.value;
  if (!state) return;
  const result = cancel ? state.start : Number(displayed.value);
  drag.value = undefined;
  draft.value = undefined;
  tracking?.abort();
  tracking = undefined;
  if (cancel || result === state.start) emit("preview", state.start);
  else emit("change", result);
};

/** 操作の中断時は元の座標に戻す。 */
const cancelDrag = (): void => finishDrag(true);

/** ラベルにフォーカスがなくても Esc を受け付ける。 */
const cancelOnEscape = (event: KeyboardEvent): void => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  cancelDrag();
};

/** 直前の欄を確定し、ラベルの外でもドラッグを追跡する。 */
const startDrag = (event: PointerEvent): void => {
  if (!event.isPrimary || event.button !== 0 || drag.value) return;
  const input = document.activeElement;
  const typed = draft.value === undefined ? undefined
    : readNumber(draft.value, props.min, props.max, props.precision);
  if (input instanceof HTMLInputElement) input.blur();
  tracking = new AbortController();
  const options = { capture: true, signal: tracking.signal };
  drag.value = { id: event.pointerId, x: event.clientX, start: typed ?? props.value };
  window.addEventListener("keydown", cancelOnEscape, options);
  window.addEventListener("pointermove", moveDrag, options);
  window.addEventListener("pointerup", releaseDrag, options);
  window.addEventListener("pointercancel", cancelDrag, options);
  window.addEventListener("blur", cancelDrag, { signal: tracking.signal });
};

/** 1px 移動するごとに 1 単位調整する。 */
const moveDrag = (event: PointerEvent): void => {
  const state = drag.value;
  if (!state || event.pointerId !== state.id) return;
  const delta = Math.round(event.clientX - state.x);
  const value = delta === 0 ? state.start : stepValue(state.start + delta);
  if (String(value) === displayed.value) return;
  draft.value = String(value);
  emit("preview", value);
};

/** 最後の move が省略された場合も、放した位置で確定する。 */
const releaseDrag = (event: PointerEvent): void => {
  if (event.pointerId !== drag.value?.id) return;
  moveDrag(event);
  finishDrag(false);
};

onBeforeUnmount(cancelDrag);
</script>

<template>
  <div class="number-field" @pointerdown.capture="onFieldPress" @click.capture="onFieldClick">
    <ElInput :id="id" class="inspector-number" :class="{ 'is-dragging': drag }"
      :model-value="displayed" inputmode="decimal" autocomplete="off" container-role="spinbutton"
      :aria-valuemin="min" :aria-valuemax="max" :aria-valuenow="value"
      :aria-label="label" :title="label" @update:model-value="draft = $event"
      @keydown="onKey" @keyup.enter="onKey" @blur="commit">
      <template v-if="prefix || $slots.default" #prefix>
        <span class="number-label" :title="label + '（左右にドラッグして調整）'"
          @pointerdown.prevent.stop="startDrag"
          @dragstart.prevent @click.stop><slot>{{ prefix }}</slot></span>
      </template>
      <template v-if="suffix" #suffix>{{ suffix }}</template>
    </ElInput>
  </div>
</template>

<style scoped lang="scss">
.number-field { min-width: 0; }
.number-label {
  display: inline-flex;
  align-items: center;
  height: 28px;
  min-width: 16px;
  margin-left: -6px;
  padding-left: 6px;
  cursor: ew-resize;
  touch-action: none;
  user-select: none;
  pointer-events: auto;
  &:hover { color: var(--kmsk-accent); }
  :deep(img) { pointer-events: none; }
}
.inspector-number.is-dragging {
  .number-label { color: var(--kmsk-accent); }
  :deep(.el-input__wrapper) { box-shadow: inset 0 0 0 1px var(--kmsk-accent); }
}
</style>
