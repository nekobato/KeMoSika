<script setup lang="ts">
/** レイヤー選択と個別プロパティを併置し、互いに独立してスクロールする。 */
import { computed, ref, watch } from "vue";
import type { LayoutData, LayoutItemData, KeyboardKeyData } from "@shared/types";
import type { LayerSelectionRequest } from "@/utils/layerOrder";
import { layerHints, itemName, movementKeys, selectionBounds, shiftItems, type Geometry } from "@/composables/edit/selection";
import { useStore } from "@/store";
import LayerPanel from "./LayerPanel.vue";
import StudioIcon from "./StudioIcon.vue";
import ItemThumbnail from "./ItemThumbnail.vue";
import type { ItemSlot } from "@/composables/edit/imageRequest";
import { matchCode } from "@/utils/keyCodes";
import type { DecorationDirection } from "@/composables/edit/decoration";
import DecorationProperties from "./DecorationProperties.vue";
import MouseProperties from "./MouseProperties.vue";
import KeySkin from "./KeySkin.vue";
import KeyBinding from "./KeyBinding.vue";
import KeyLettering from "./KeyLettering.vue";
import TextColor from "./TextColor.vue";
import { recolor } from "@/composables/edit/keySettings";
import PositionControls from "./PositionControls.vue";
import GeometryFields from "./GeometryFields.vue";

const props = defineProps<{
  layout: LayoutData;
  selected: LayoutItemData[];
  hidden: string[];
  detail?: LayoutItemData;
}>();
const emit = defineEmits<{
  close: [];
  actions: [];
  align: [];
  select: [request: LayerSelectionRequest];
  range: [ids: string[]];
  detail: [id?: string];
  toggle: [id: string];
  reorder: [ids: string[]];
  moveDecoration: [direction: DecorationDirection];
  settings: [];
  background: [];
  styles: [];
  refresh: [];
  label: [draft?: KeyboardKeyData];
  image: [slot: ItemSlot];
  message: [value: string];
}>();
const store = useStore();
const properties = ref<HTMLElement>();
const space = computed(() => {
  const matches = props.layout.keys.filter(item => item.type === "key" && item.codeMap.length === 1 && matchCode(item.codeMap[0]) === "Space");
  return matches.length === 1 ? matches[0].id : undefined;
});
const keyTab = ref<"入力" | "文字" | "外観" | "配置">("入力");
const lettering = computed(() => props.selected.filter((item): item is KeyboardKeyData => item.type === "key" && !!item.text));

/** レイアウトと個別対象が変わっていないときだけ確定する。 */
const changeItem = (updated: LayoutItemData, message?: string) => {
  if (props.detail?.id !== updated.id || !store.updateItem(props.layout.id, updated)) return;
  if (message) emit("message", message);
};

/** 文字がある選択キーだけをまとめて変更し、1回で戻せるようにする。 */
const changeColor = (color: string) => {
  if (props.layout.id !== store.activeLayout?.id) return;
  recolor(lettering.value, color);
  if (store.commitEdits(props.layout.id)) emit("message", lettering.value.length + "個の文字色を変更しました");
};
const wasd = computed(() => movementKeys(props.layout.keys));
const bounds = computed(() => selectionBounds(props.selected));
const ids = computed(() => props.selected.map(item => item.id));
const multiple = computed(() => props.selected.length > 1);
const labels = computed(() => {
  const hints = layerHints(props.selected);
  const names = new Set<string>();
  const repeated = new Set<string>();
  for (const item of props.selected) {
    const label = itemName(item);
    if (names.has(label)) repeated.add(label);
    names.add(label);
  }
  return new Map(props.selected.map(item => [
    item.id, repeated.has(itemName(item)) ? itemName(item) + " " + hints.get(item.id) : itemName(item)
  ]));
});
const firstMouse = computed(() => props.selected.find(item => item.type === "mouse"));
const individual = computed(() => firstMouse.value && props.selected.length === 2 ? "マウスを編集" : "個別に編集");

watch(() => [props.detail?.id, ids.value.join("\0")], () => {
  if (properties.value) properties.value.scrollTop = 0;
}, { flush: "post" });

/** 単独ならその項目だけ、グループなら外接枠の原点に合わせて全員を同じだけ動かす。 */
const move = (patch: Partial<Geometry>, save: boolean) => {
  if (props.layout.id !== store.activeLayout?.id) return;
  const { detail, selected } = props;
  if (detail) Object.assign(detail, patch);
  else {
    const box = bounds.value;
    if (patch.x !== undefined) shiftItems(selected, "x", patch.x - box.x);
    if (patch.y !== undefined) shiftItems(selected, "y", patch.y - box.y);
  }
  if (save) store.commitEdits(props.layout.id);
  emit("refresh");
};
</script>

<template>
  <div class="studio-inspector">
    <header>
      <StudioIcon name="layerPanel" /><h2>レイヤー</h2>
      <small>{{ layout.keys.length }} 個</small>
      <button class="studio-button compact" aria-label="レイヤーの操作" title="レイヤーの操作" @click="emit('actions')"><StudioIcon name="more" /></button>
      <button class="studio-button compact" aria-label="レイヤーを閉じる" @click="emit('close')"><StudioIcon name="close" /></button>
    </header>
    <LayerPanel modern :items="layout.keys" :selected-item-ids="ids" :hidden-item-ids="hidden"
      @select="emit('select', $event)" @toggle-visibility="emit('toggle', $event)" @reorder="emit('reorder', $event)" />
    <section ref="properties" class="properties" :key="layout.id" aria-label="プロパティ">
      <div class="heading">
        <h3>{{ selected.length ? "プロパティ" : "キャンバス" }}</h3>
        <b v-if="multiple">{{ selected.length }}個を選択中</b>
        <button v-else-if="detail" class="studio-button badge" :title="itemName(detail)" aria-label="選択した項目の操作" @click="emit('actions')">
          <ItemThumbnail :item="detail" /><span>{{ itemName(detail) }}</span>
        </button>
      </div>
      <div v-if="multiple" class="studio-group targets">
        <div class="studio-switch">
          <button :aria-pressed="!detail" @click="emit('detail')">まとめて</button>
          <button :aria-pressed="!!detail" @click="emit('detail', detail?.id ?? firstMouse?.id ?? selected[0].id)">
            {{ detail ? "個別に編集" : individual }}
          </button>
        </div>
        <div class="targets-list">
          <button v-for="row in selected" :key="row.id" class="studio-button target"
            :aria-label="labels.get(row.id) + ' だけを編集'" :aria-pressed="detail?.id === row.id"
            :title="labels.get(row.id)" @click="emit('detail', row.id)">
            <ItemThumbnail :item="row" :size="28" /><span v-if="selected.length <= 2">{{ labels.get(row.id) }}</span>
          </button>
        </div>
        <small v-if="detail">{{ selected.length }}個を選択したまま、{{ labels.get(detail.id) }} だけを変更します。</small>
      </div>
      <div v-if="!selected.length" class="studio-group">
        <button class="studio-button row" @click="emit('settings')">
          <span>{{ layout.name }}</span><small>{{ layout.width }} × {{ layout.height }}</small><StudioIcon name="right" />
        </button>
        <button class="studio-button row" @click="emit('background')">配信用の背景<small>{{ layout.background.color }}</small><StudioIcon name="right" /></button>
        <button v-if="wasd.length" class="studio-button row" @click="emit('range', wasd)">WASD<small>4個を選択</small><StudioIcon name="right" /></button>
        <small>目のボタンは編集画面だけに反映されます。</small>
      </div>
      <div v-else-if="!detail" class="studio-group">
        <button v-if="selected.some(row => row.type === 'key')" class="studio-button framed" @click="emit('styles')">
          <StudioIcon name="palette" />スタイルを変更
        </button>
        <TextColor v-if="lettering.length" :targets="lettering" @change="changeColor" />
        <div class="dimensions"><span>選択範囲</span><strong>{{ bounds.width }} × {{ bounds.height }} px</strong></div>
        <GeometryFields :value="{ x: bounds.x, y: bounds.y }" @preview="move($event, false)" @change="move($event, true)" />
        <small>枠をドラッグすると{{ selected.length }}個とも移動します。</small>
        <button class="studio-button framed" @click="emit('align')"><StudioIcon name="rowAlign" />整列と間隔</button>
        <button class="studio-button framed" @click="emit('actions')">選択した項目の操作</button>
      </div>
      <div v-else-if="hidden.includes(detail.id)" class="studio-group">
        <b>編集画面で非表示</b>
        <span>配信では引き続き表示されます。</span>
        <button class="studio-button framed" @click="emit('toggle', detail.id)"><StudioIcon name="reveal" />編集画面に再表示</button>
      </div>
      <div v-else :key="detail.id" class="studio-group">
        <template v-if="detail.type === 'key'">
          <div class="studio-switch property-tabs">
            <button v-for="tab in (['入力', '文字', '外観', '配置'] as const)" :key="tab" :aria-pressed="keyTab === tab" @click="keyTab = tab">{{ tab }}</button>
          </div>
          <KeyBinding v-if="keyTab === '入力'" :item="detail" @change="changeItem" @label="emit('label', $event)">
            <GeometryFields :value="{ x: detail.x, y: detail.y }" @preview="move($event, false)" @change="move($event, true)" />
            <button class="studio-button size" @click="keyTab = '配置'">サイズ<small>{{ detail.width }} × {{ detail.height }} px</small><StudioIcon name="right" /></button>
          </KeyBinding>
          <button v-if="keyTab === '外観'" class="studio-button framed" @click="emit('styles')">
            <StudioIcon name="palette" />スタイルを変更
          </button>
          <KeySkin v-if="keyTab === '外観'" :item="detail" @change="changeItem" @image="emit('image', $event)" />
          <KeyLettering v-if="keyTab === '文字'" :item="detail" @change="changeItem" @preview="Object.assign(detail, $event)" />
          <div v-show="keyTab === '配置'">
            <PositionControls :item="detail" @preview="move($event, false)" @change="move($event, true)" />
          </div>
        </template>
        <DecorationProperties v-else-if="detail.type === 'decoration'" :item="detail" :items="layout.keys"
          @image="emit('image', 'decoration')" @move="emit('moveDecoration', $event)">
          <GeometryFields :value="detail" @preview="move($event, false)" @change="move($event, true)" />
        </DecorationProperties>
        <MouseProperties v-else :item="detail" :space="space" @image="emit('image', $event)" @change="changeItem"
          @range="emit('range', $event)" @preview="Object.assign(detail, $event)">
          <PositionControls :item="detail" @preview="move($event, false)" @change="move($event, true)" />
        </MouseProperties>
        <button v-if="!multiple && wasd.includes(detail.id)" class="studio-button framed" @click="emit('range', wasd)">WASD を選択</button>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.studio-inspector {
  display: grid; grid-template-rows: 56px minmax(120px, 40%) minmax(0, 1fr);
  height: 100%; min-width: 0; padding-inline: 20px;
  header, .heading, .dimensions { display: flex; align-items: center; gap: 8px; }
  header { border-bottom: 1px solid var(--line); }
  h2 { font-size: 18px; margin: 0 auto 0 0; }
  h3 { font-size: 17px; margin: 0 auto 0 0; }
  small { color: var(--muted); font-size: 13px; line-height: 1.6; }
  .heading { height: 56px; color: var(--ink); }
  .heading b { color: var(--accent); }
  .properties { min-height: 0; overflow-y: auto; scrollbar-width: thin; border-top: 1px solid var(--line); padding-bottom: 24px; }
  .targets { margin-bottom: 12px; }
  .targets-list { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: thin; }
  .target { flex: 1; min-width: 52px; min-height: 44px; padding: 0 8px; background: var(--paper); }
  .target[aria-pressed=true] { border-color: var(--accent); }
  .badge { background: var(--soft); max-width: 56%; padding: 0 12px; min-height: 36px; }
  .studio-button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row small { white-space: nowrap; }
  .property-tabs { position: sticky; top: 0; z-index: 2; }
  .property-tabs button { min-height: 32px; }
  .size { justify-content: space-between; padding-inline: 4px; color: var(--muted); }
  .size small { margin-left: auto; color: var(--ink); }
  .dimensions { justify-content: space-between; color: var(--muted); }
}
</style>
