<script setup lang="ts">
/** ビジュアライザーと入力テストで同じ順番・押下条件・ロック表示・マウス描画を使う。 */
import { computed } from "vue";
import type { LayoutItemData, MouseState } from "@shared/types";
import type { MouseMotionVisualState } from "@/utils/mouseMotion";
import { isKeyboardKeyActive } from "@/utils/keyActivation";
import DecorationImage from "@/components/DecorationImage.vue";
import KeyboardButton from "./KeyboardButton.vue";
import Mouse from "./Mouse.vue";

const props = defineProps<{
  items: LayoutItemData[];
  activeKeys: string[];
  capsLock: boolean;
  mouse: MouseState;
  motion: MouseMotionVisualState;
}>();
const shift = computed(() => props.activeKeys.includes("shift"));
</script>

<template>
  <template v-for="item in items" :key="item.id">
    <KeyboardButton v-if="item.type === 'key'" :key-data="item" :shift-pressed="shift" :caps-lock-active="capsLock"
      :is-down="isKeyboardKeyActive(item.codeMap, activeKeys, item.activationMode)" />
    <DecorationImage v-else-if="item.type === 'decoration'" :item="item" />
    <Mouse v-else :data="item" :states="mouse" :motion="motion" />
  </template>
</template>
