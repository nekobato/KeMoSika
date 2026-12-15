<script setup lang="ts">
import { computed } from "vue";
import { getStoredImageSource } from "@shared/imageAssets";
import type { MouseData } from "@shared/types";
import type { MouseImageType } from "@/types/app";
import {
  DEFAULT_MOUSE_BASE_IMAGE_ID,
  DEFAULT_MOUSE_BUTTON_IMAGE_IDS,
  resolveMouseVisualLayers,
} from "@/components/mouseLayers";
import { DEFAULT_MOUSE_SPEED_SENSITIVITY, MOUSE_SPEED_SENSITIVITY_RANGE } from "@/constants/mouseMotion";
import ItemGeometry from "./ItemGeometry.vue";
import InspectorColor from "./InspectorColor.vue";
import InspectorNumber from "./InspectorNumber.vue";

/** 本体、ポインター、押下画像を独立して編集する。 */
const { mouseData } = defineProps<{ mouseData: MouseData }>();
const emit = defineEmits<{
  preview: [item: MouseData];
  change: [mouse: MouseData];
  openImageDialog: [type: MouseImageType];
}>();
const buttons = [
  ["left", "左ボタン"], ["right", "右ボタン"], ["middle", "中ボタン"],
  ["x1", "X1"], ["x2", "X2"],
] as const;
const ringImages = [["ring", "リング画像"], ["pointer", "ポインター画像"]] as const;
const layers = computed(() => resolveMouseVisualLayers({
  baseImageId: mouseData.images.mouseDefault,
  fallbackBaseImageId: DEFAULT_MOUSE_BASE_IMAGE_ID,
  fallbackButtonImageIds: DEFAULT_MOUSE_BUTTON_IMAGE_IDS,
  buttonOverlays: mouseData.buttonOverlays,
  pressedButtons: [1, 2, 3, 4, 5],
}));
const previews = computed(() => buttons.map(([button, label]) => ({
  key: `${button}Active` as const,
  label,
  image: layers.value.buttonLayers.find((layer) => layer.button === button)?.imageId,
})));

/** 既存の画像を維持したままリングの値を更新する。 */
const updateRing = (patch: Partial<MouseData["ring"]>): void => {
  emit("change", { ...mouseData, ring: { ...mouseData.ring, ...patch } });
};
</script>

<template>
  <ItemGeometry :item="mouseData" @preview="emit('preview', { ...mouseData, ...$event })" @change="emit('change', { ...mouseData, ...$event })" />
  <details open class="panel-section">
    <summary>本体</summary>
    <div class="panel-stack">
      <button class="image-slot" type="button" title="押下状態にかかわらず表示する画像"
        @click="emit('openImageDialog', 'mouseDefault')">
        <span class="slot-preview"><img :src="getStoredImageSource(layers.baseImageId)" alt="" /></span>
        本体画像
        <img class="panel-end" src="@/assets/inspector/next.svg?url" alt="" />
      </button>
      <div class="panel-row">
        <label for="mouse-shadow">影</label>
        <ElSwitch id="mouse-shadow" class="panel-end" size="small" :model-value="mouseData.shadow"
          @update:model-value="emit('change', { ...mouseData, shadow: Boolean($event) })" />
      </div>
    </div>
  </details>
  <details open class="panel-section">
    <summary>ポインターリング</summary>
    <div class="panel-stack">
      <div class="panel-pair">
        <InspectorNumber id="mouse-ring-size" label="リングの直径（px）" prefix="直径"
          :value="mouseData.ring.size" :min="0" :max="4096" @change="updateRing({ size: $event })" />
        <InspectorNumber id="mouse-speed-sensitivity" label="速度感度（1〜100）" prefix="感度"
          :value="mouseData.ring.speedSensitivity ?? DEFAULT_MOUSE_SPEED_SENSITIVITY"
          v-bind="MOUSE_SPEED_SENSITIVITY_RANGE" @change="updateRing({ speedSensitivity: $event })" />
      </div>
      <InspectorColor label="リングとポインターの色" :value="mouseData.ring.color"
        title="独自画像を使っていない部分に反映されます" @change="updateRing({ color: $event })" />
      <button v-for="[key, label] in ringImages" :key="key" class="image-slot" type="button"
        @click="emit('openImageDialog', key)">
        <span v-if="mouseData.ring.images[key]" class="slot-preview">
          <img :src="getStoredImageSource(mouseData.ring.images[key])" alt="" />
        </span>
        <img v-else-if="key === 'ring'" src="@/assets/inspector/ring.svg?url" alt="" />
        <img v-else src="@/assets/inspector/pointer.svg?url" alt="" />
        {{ label }}
        <img v-if="mouseData.ring.images[key]" class="panel-end" src="@/assets/inspector/next.svg?url" alt="" />
        <img v-else class="panel-end" src="@/assets/inspector/plusMuted.svg?url" alt="" />
      </button>
    </div>
  </details>
  <details class="panel-section">
    <summary>ボタン押下<span class="panel-note panel-end">{{ previews.length }}</span></summary>
    <div class="panel-stack">
      <p class="panel-note" title="同時に押したボタンの画像はそれぞれ本体に重なります。">本体と同じサイズの透過PNG</p>
      <button v-for="entry in previews" :key="entry.key" type="button" class="image-slot"
        @click="emit('openImageDialog', entry.key)">
        <span class="slot-preview">
          <img :src="getStoredImageSource(layers.baseImageId)" alt="" />
          <img v-if="entry.image" :src="getStoredImageSource(entry.image)" alt="" />
        </span>
        {{ entry.label }}
        <img v-if="entry.image" class="panel-end" src="@/assets/inspector/next.svg?url" alt="" />
        <img v-else class="panel-end" src="@/assets/inspector/plusMuted.svg?url" alt="" />
      </button>
    </div>
  </details>
</template>
