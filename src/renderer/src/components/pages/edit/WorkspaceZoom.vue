<script setup lang="ts">
/** キャンバス倍率を作業面の下端から操作する。 */
import StudioIcon from "./StudioIcon.vue";
import { zoomSteps } from "@/composables/edit/viewport";
defineProps<{ percent: number }>();
defineEmits<{ step: [direction: number]; resize: [zoom?: number] }>();
</script>

<template>
  <div class="zoom" role="group" aria-label="表示倍率">
    <div class="controls">
      <button class="studio-button compact" aria-label="縮小" :disabled="percent <= 10" @click="$emit('step', -1)"><StudioIcon name="minus" /></button>
      <label>
        {{ percent }}%
        <select aria-label="倍率を選択" :value="percent" @change="$emit('resize', Number(($event.target as HTMLSelectElement).value) / 100)">
          <option v-if="!zoomSteps.includes(percent / 100)" :value="percent" disabled>{{ percent }}%</option>
          <option v-for="step in zoomSteps" :key="step" :value="step * 100">{{ step * 100 }}%</option>
        </select>
      </label>
      <button class="studio-button compact" aria-label="拡大" :disabled="percent >= 400" @click="$emit('step', 1)"><StudioIcon name="plus" /></button>
    </div>
    <button class="studio-button framed compact" title="全体を表示" aria-label="全体を表示" @click="$emit('resize')"><StudioIcon name="fit" /></button>
  </div>
</template>

<style scoped lang="scss">
.zoom, .controls { display: flex; align-items: center; }
.zoom { position: absolute; right: 20px; bottom: 20px; gap: 8px; z-index: 2; }
.controls {
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px var(--edge), 0 2px 4px #24385d0a;
  background: white;
  label { position: relative; text-align: center; min-width: 56px; font-size: 16px; font-weight: 600; }
  label:focus-within { outline: 2px solid var(--accent); }
  select { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
}
</style>
