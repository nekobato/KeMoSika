<script setup lang="ts">
/** 本体、リング、5つの押下画像を別々に調整する。配置はキーと共通の入力欄を使う。 */
import { computed, ref } from "vue";
import type { MouseButtonCode, MouseData } from "@shared/types";
import { getStoredImageSource } from "@shared/imageAssets";
import { useStore } from "@/store";
import { assetName, imageTitles, type MouseSlot } from "@/composables/edit/imageRequest";
import { DEFAULT_MOUSE_SPEED_SENSITIVITY, MOUSE_SPEED_SENSITIVITY_RANGE } from "@/constants/mouseMotion";
import { mouseButtonDefinitions } from "@/utils/mouseButtons";
import { DEFAULT_MOUSE_BASE_IMAGE_ID } from "@/components/mouseLayers";
import InspectorNumber from "../config/InspectorNumber.vue";
import InspectorColor from "../config/InspectorColor.vue";
import StudioIcon from "./StudioIcon.vue";
import ItemThumbnail from "./ItemThumbnail.vue";

const props = defineProps<{ item: MouseData; space?: string }>();
const emit = defineEmits<{
  change: [mouse: MouseData];
  preview: [mouse: MouseData];
  image: [slot: MouseSlot];
  range: [ids: string[]];
}>();
const store = useStore();
const tab = ref<"本体" | "リング" | "ボタン" | "配置">("本体");
const sensitivity = computed(() => props.item.ring.speedSensitivity ?? DEFAULT_MOUSE_SPEED_SENSITIVITY);
const slider = ref<number>();
const pressed = ref<MouseButtonCode>(1);
const bodyName = computed(() => {
  const image = store.images.find(row => row.id === props.item.images.mouseDefault);
  return image ? assetName(image) : "標準";
});
const colors = ["#173556", "#2856D5", "#9655BC", "#CC4E67", "#238277", "#FFFFFF"];
const buttons = mouseButtonDefinitions.map(button => ({ ...button, slot: `${button.name}Active` as const }));

/** リングの変更を本体のサイズや画像に反映させない。 */
const changeRing = (patch: Partial<MouseData["ring"]>, preview = false) => {
  const item = { ...props.item, ring: { ...props.item.ring, ...patch } };
  if (preview) emit("preview", item);
  else emit("change", item);
};

/** スライダー操作は指を離したときの1回だけ保存する。 */
const finishSlider = (event: Event) => {
  changeRing({ speedSensitivity: (event.target as HTMLInputElement).valueAsNumber });
  slider.value = undefined;
};

/** カスタム画像を外した箇所だけ共通色に戻す。 */
const clearImage = (slot: "ring" | "pointer") => {
  changeRing({ images: { ...props.item.ring.images, [slot]: "" } });
};
</script>

<template>
  <div class="studio-switch mouse-tabs">
    <button v-for="name in (['本体', 'リング', 'ボタン', '配置'] as const)" :key="name"
      :aria-pressed="tab === name" @click="tab = name">{{ name }}</button>
  </div>
  <template v-if="tab === '本体'">
    <button class="studio-button row" @click="emit('image', 'mouseDefault')">
      <img class="body" :src="getStoredImageSource(item.images.mouseDefault || DEFAULT_MOUSE_BASE_IMAGE_ID)" alt="" />
      本体画像<small>{{ bodyName }}</small><StudioIcon name="right" />
    </button>
    <div class="line">
      <span>本体の影</span>
      <div class="studio-switch">
        <button :aria-pressed="item.shadow === false" @click="emit('change', { ...item, shadow: false })">オフ</button>
        <button :aria-pressed="item.shadow !== false" @click="emit('change', { ...item, shadow: true })">オン</button>
      </div>
    </div>
    <button class="studio-button row" @click="tab = '配置'">サイズ<small>{{ item.width }} × {{ item.height }} px</small><StudioIcon name="right" /></button>
    <button v-if="space" class="studio-button framed" @click="emit('range', [space, item.id])">Space と一緒に選択</button>
  </template>
  <div v-else-if="tab === 'リング'" class="studio-group ring">
    <div class="line">
      <span>直径</span>
      <InspectorNumber label="リングの直径" :value="item.ring.size" prefix="⌀" suffix="px" :min="0" :max="4096"
        @preview="changeRing({ size: $event }, true)" @change="changeRing({ size: $event })" />
    </div>
    <div class="line">
      <span>速度感度</span>
      <input class="slider" type="range" aria-label="速度感度のスライダー" v-bind="MOUSE_SPEED_SENSITIVITY_RANGE"
        :value="slider ?? sensitivity" @input="slider = ($event.target as HTMLInputElement).valueAsNumber" @change="finishSlider" />
      <InspectorNumber label="速度感度" :value="slider ?? sensitivity" v-bind="MOUSE_SPEED_SENSITIVITY_RANGE"
        @change="changeRing({ speedSensitivity: $event })" />
    </div>
    <div class="line">
      <span>リングとポインターの色</span>
      <InspectorColor class="color" label="共通色" :value="item.ring.color" @change="changeRing({ color: $event })" />
    </div>
    <div class="line colors">
      <button v-for="color in colors" :key="color" class="studio-button compact" :aria-pressed="color === item.ring.color.toUpperCase()"
        :aria-label="'共通色 ' + color" @click="changeRing({ color })"><i :style="{ backgroundColor: color }" /></button>
    </div>
    <div class="studio-split">
      <div v-for="slot in (['ring', 'pointer'] as const)" :key="slot">
        <button class="studio-button framed" @click="emit('image', slot)">
          <img v-if="item.ring.images[slot]" :src="getStoredImageSource(item.ring.images[slot])" alt="" />{{ imageTitles[slot] }}
        </button>
        <button v-if="item.ring.images[slot]" class="studio-button" :aria-label="imageTitles[slot] + 'を解除'" @click="clearImage(slot)">解除</button>
      </div>
    </div>
    <small>色は独自画像を使っていない部分に反映します。</small>
  </div>
  <template v-else-if="tab === 'ボタン'">
    <div class="button-list">
      <div v-for="{ code, name, slot } in buttons" :key="slot" class="line">
        <button class="studio-button see" :aria-pressed="pressed === code" :aria-label="imageTitles[slot] + ' の押下を確認'" @click="pressed = code">
          <ItemThumbnail :size="40" :item="item" :button="pressed === code ? code : undefined" />
          {{ imageTitles[slot] }}
        </button>
        <button class="studio-button pick" :aria-label="imageTitles[slot] + ' の画像を選択'" @click="pressed = code; emit('image', slot)">
          {{ item.buttonOverlays[name].active ? "変更" : pressed === code ? "押下を表示中" : "画像を選択" }}<StudioIcon name="right" />
        </button>
      </div>
    </div>
    <small>ボタンごとに本体と同じ大きさの透過画像を重ねられます。</small>
  </template>
  <div v-show="tab === '配置'" class="studio-group">
    <slot />
    <button class="studio-button row" @click="tab = 'リング'">ポインターリング<small>{{ item.ring.size }} px</small><StudioIcon name="right" /></button>
    <small>X と Y は本体の左上の座標です。</small>
  </div>
</template>

<style scoped lang="scss">
.mouse-tabs { position: sticky; top: 0; z-index: 2; }
.mouse-tabs button { min-height: 32px; }
.line { display: flex; align-items: center; gap: 8px; justify-content: space-between; color: var(--muted); }
.line > span { flex: none; }
.line .studio-switch button { width: 64px; }
.line .number-field { max-width: 112px; }
.line :deep(.el-input__wrapper) { min-height: 40px; }
.line :deep(.el-input__inner) { text-align: right; color: var(--ink); }
.color { min-width: 0; max-width: 124px; }
.slider { width: 104px; accent-color: var(--accent); }
.colors i { width: 28px; height: 28px; border-radius: 6px; border: 1px solid var(--line); }
.studio-split button { width: 100%; padding: 0 4px; gap: 4px; font-size: 14px; }
.studio-split img { width: 24px; height: 24px; object-fit: contain; }
.body { height: 44px; width: 32px; object-fit: contain; }
.row small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 44%; }
.button-list { display: grid; gap: 4px; }
.see, .pick { padding-inline: 8px; min-height: 48px; font-size: 14px; }
.see { flex: 1; justify-content: flex-start; color: var(--ink); }
.pick { color: var(--muted); }
small { color: var(--muted); font-size: 13px; }
</style>
