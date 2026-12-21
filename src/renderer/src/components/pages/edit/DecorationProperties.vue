<script setup lang="ts">
/** 飾りは画像と配置だけを編集する。入力の割り当てやキーの外観は持たない。 */
import { computed, ref } from "vue";
import type { DecorationData, LayoutItemData } from "@shared/types";
import { decorationOrder, type DecorationDirection } from "@/composables/edit/decoration";
import ItemThumbnail from "./ItemThumbnail.vue";
import StudioIcon from "./StudioIcon.vue";

const props = defineProps<{ item: DecorationData; items: LayoutItemData[] }>();
const emit = defineEmits<{ image: []; move: [direction: DecorationDirection] }>();
const tab = ref<"画像" | "配置">("画像");
const order = computed(() => decorationOrder(props.items, props.item));
</script>

<template>
  <div class="studio-switch" role="group" aria-label="飾りのプロパティ">
    <button :aria-pressed="tab === '画像'" @click="tab = '画像'">画像</button>
    <button :aria-pressed="tab === '配置'" @click="tab = '配置'">配置</button>
  </div>
  <template v-if="tab === '画像'">
    <div class="asset">
      <ItemThumbnail :item="item" :size="52" />
      <strong :title="item.name">{{ item.name }}</strong>
      <button class="studio-button framed" @click="emit('image')">画像を変更</button>
    </div>
    <div class="order"><span>重なり順</span><b>{{ order.label }}</b></div>
    <div class="studio-split">
      <button class="studio-button layer" :disabled="!order.front" @click="emit('move', 'front')">
        <StudioIcon name="layerUp" />前面へ
      </button>
      <button class="studio-button layer" :disabled="!order.back" @click="emit('move', 'back')">
        <StudioIcon name="layerDown" />背面へ
      </button>
    </div>
    <small>一覧の行をドラッグしても移動できます。</small>
  </template>
  <template v-else>
    <slot />
    <button class="studio-button framed" @click="emit('image')">画像を変更</button>
    <small>画像のサイズは配信画面にも反映されます。</small>
  </template>
</template>

<style scoped lang="scss">
.asset, .order { display: flex; align-items: center; gap: 12px; font-size: 14px; }
.asset {
  padding: 12px; border-radius: 8px; background: var(--paper);
  strong { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .studio-button { padding-inline: 12px; font-size: 14px; }
}
.order { justify-content: space-between; }
.order span, small { color: var(--muted); }
.studio-button.layer { color: var(--accent); background: var(--soft); }
.studio-button.layer:enabled:hover { box-shadow: inset 0 0 0 1px var(--accent); }
small { line-height: 1.6; }
</style>
