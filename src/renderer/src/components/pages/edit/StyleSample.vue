<script setup lang="ts">
/** プリセット、保存前のマイスタイル、共有確認で同じキー描画を使う。 */
import { computed } from "vue";
import { styleExample, type KeyStyle } from "@shared/keyStyles";
import KeyboardButton from "@/components/KeyboardButton.vue";
import type { KeyboardKeyData } from "@shared/types";

const props = defineProps<{ styleData: KeyStyle; pressed?: boolean; wide?: boolean; column?: boolean }>();

/** 表示幅に合わせて位置だけを変える。 */
const sample = (label: string, width: number, x: number): KeyboardKeyData => styleExample(props.styleData, label, width, x);
const labels = computed(() => props.column ?
  [sample("W", 80, 72), { ...sample("Shift", 144, 40), y: 100 }, { ...sample("ジャンプ", 224, 0), y: 200 }] :
  props.wide ?
  [sample("W", 80, 0), sample("Shift", 144, 96), sample("ジャンプ", 224, 256)] :
  props.styleData.id === "simple" ?
    [sample("W", 80, 0), sample("A", 80, 96), sample("S", 80, 192)] :
    [sample("W", 80, 0), sample("Shift", 160, 96)]);
</script>

<template>
  <div class="style-sample" :class="{ wide, column, simple: styleData.id === 'simple' }" inert aria-hidden="true">
    <div class="strip">
      <KeyboardButton v-for="item in labels" :key="item.id" :key-data="item" :is-down="pressed" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.style-sample { position: relative; width: 100%; height: 72px; overflow: hidden; pointer-events: none; }
.strip { will-change: transform; position: absolute; width: 256px; height: 80px; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(.65); }
.simple .strip { width: 272px; font-weight: 400; }
.column { height: 340px; }
.column .strip { width: 224px; height: 280px; transform: translate(-50%, -50%); }
.wide { height: 92px; }
.wide .strip { width: 480px; transform: translate(-50%, -50%); }
@media (max-height: 700px) { .wide { height: 76px; } .wide .strip { transform: translate(-50%, -50%) scale(.8); } }
@media (max-width: 1040px) { .style-sample:not(.wide, .column) .strip { transform: translate(-50%, -50%) scale(.58); } }
</style>
