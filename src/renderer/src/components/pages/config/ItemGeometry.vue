<script setup lang="ts">
import type { LayoutItemData } from "@shared/types";
import InspectorNumber from "./InspectorNumber.vue";

/** キーとマウスで位置・サイズ・回転を共通化する。 */
defineProps<{ item: LayoutItemData }>();
const emit = defineEmits<{
  preview: [patch: Partial<Pick<LayoutItemData, "x" | "y" | "width" | "height" | "rotation">>];
  change: [patch: Partial<Pick<LayoutItemData, "x" | "y" | "width" | "height" | "rotation">>];
}>();
const fields = [
  ["x", "X", "X座標"], ["y", "Y", "Y座標"],
  ["width", "W", "幅"], ["height", "H", "高さ"],
] as const;
</script>

<template>
  <details class="panel-section" open>
    <summary>位置とサイズ</summary>
    <div class="panel-stack panel-pair">
      <InspectorNumber
        v-for="[key, prefix, label] in fields" :key="key"
        :id="`inspector-${item.type}-${prefix.toLowerCase()}`"
        :label="label" :prefix="prefix" :value="item[key]"
        :min="key === 'width' || key === 'height' ? 1 : -4096" :max="4096"
        @preview="emit('preview', { [key]: $event })"
        @change="emit('change', { [key]: $event })"
      />
      <InspectorNumber
        :id="`inspector-${item.type}-rotation`" label="回転" suffix="°"
        angle :value="item.rotation" @preview="emit('preview', { rotation: $event })" :min="-360" :max="360"
        @change="emit('change', { rotation: $event })"
      >
        <img src="@/assets/inspector/rotate.svg?url" alt="" />
      </InspectorNumber>
    </div>
  </details>
</template>
