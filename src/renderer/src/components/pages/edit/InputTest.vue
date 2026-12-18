<script setup lang="ts">
/** 編集画面をそのまま保持し、配信用の描画を独立した倍率と入力で確認する。 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRef } from "vue";
import type { LayoutData, MouseState, ScrollDirection } from "@shared/types";
import { createTestInput } from "@/composables/edit/testInput";
import { useViewport } from "@/composables/edit/useViewport";
import { useMouseMotion } from "@/composables/visualizer/useMouseMotion";
import { useScrollActivity } from "@/composables/visualizer/useScrollActivity";
import { createLayoutBackgroundStyle } from "@/utils/layoutBackground";
import capture from "@/assets/editor/captureKey.svg?url";
import InputLayers from "@/components/InputLayers.vue";
import EditorDialog from "./EditorDialog.vue";
import StudioBar from "./StudioBar.vue";
import StudioIcon from "./StudioIcon.vue";
import WorkspaceZoom from "./WorkspaceZoom.vue";

const props = defineProps<{ layout: LayoutData; fromEditor?: boolean }>();
defineEmits<{ close: []; done: [] }>();
const preview = ref<HTMLElement>();
const output = ref(false);
const activity = useMouseMotion();
const wheel = useScrollActivity();
const { motion } = activity;
const wheelLabel: Record<ScrollDirection, string> = {
  up: "上スクロール", down: "下スクロール", left: "左スクロール", right: "右スクロール"
};
const input = createTestInput({
  surface: event => !!preview.value?.contains(event.target as Node),
  control: event => event.target instanceof HTMLSelectElement ||
    event.target instanceof HTMLButtonElement && ["Enter", "Space"].includes(event.code),
  focused: () => document.hasFocus() && !document.hidden,
  move: activity.registerPosition,
  scroll: wheel.registerDirection,
  reset: () => { activity.reset(); wheel.reset(); }
});
const { active, labels, locks, lockLabels, currentButtons, paused, guide, sample } = input;
const mouse = computed<MouseState>(() => ({ buttons: currentButtons.value, scrollDirections: [...wheel.directions.value] }));
const pressed = computed(() => [...labels.value, ...wheel.directions.value.map(direction => wheelLabel[direction])]);
const state = computed(() => paused.value ? "一時停止" : sample.value ? "押下の見本" : pressed.value.length ? "入力中" : "入力待ち");
const lockText = computed(() => !locks.value ? "入力待ち" : lockLabels.value.length ? lockLabels.value.join("・") + " オン" : "オフ");
const { percent, enlarged, canvasStyle, placement, resize, stepZoom } =
  useViewport(preview, toRef(props, "layout"), true, () => {});
const scene = computed(() => ({
  ...placement.value, width: props.layout.width + "px", height: props.layout.height + "px",
  ...createLayoutBackgroundStyle(props.layout.background)
}));

/** 操作ボタンをクリックした直後の Space もテスト入力として受け取る。 */
const focus = () => { preview.value?.focus({ preventScroll: true }); };

/** Tab で移動した操作欄と倍率のメニューでは、キーボード操作を続けられるようにする。 */
const focusAfterClick = (event: MouseEvent) => {
  if (event.detail && !(event.target instanceof HTMLSelectElement)) focus();
};

/** ダイアログのフォーカス復帰後にキー入力を再開する。 */
const returnToTest = () => {
  input.help(false);
  void nextTick(focus);
};

onMounted(() => {
  input.start(window, document);
  void nextTick(focus);
});
onBeforeUnmount(input.stop);
</script>

<template>
  <div class="studio test-screen" aria-label="入力テスト" @click="focusAfterClick" @dragover.prevent @drop.prevent>
    <StudioBar :name="layout.name">
      <template v-if="fromEditor">
        <button disabled class="studio-button compact" aria-label="元に戻す"><StudioIcon name="undo" /></button>
        <button disabled class="studio-button compact" aria-label="やり直す"><StudioIcon name="redo" /></button>
        <button disabled class="studio-button"><StudioIcon name="layers" />レイヤー</button>
      </template>
      <button class="studio-button exit-test" @click="$emit('close')"><StudioIcon name="captureKey" />テスト終了</button>
      <button v-if="fromEditor" class="studio-button primary" @click="$emit('done')">完了</button>
    </StudioBar>
    <main class="stage">
      <div ref="preview" class="viewport" :class="{ enlarged }" tabindex="0" aria-label="キーとマウスの入力エリア"
        @mousedown="focus" @contextmenu.prevent @auxclick.prevent>
        <div class="workspace" :style="canvasStyle" inert>
          <div class="caption" :style="{ left: placement.left, top: 'calc(' + placement.top + ' - 32px)', width: layout.width * percent / 100 + 'px' }">
            <span>{{ layout.width }} × {{ layout.height }}</span>
            <span>{{ output ? "配信用の背景" : "テスト用の背景" }}</span>
          </div>
          <div class="scene" :class="{ output }" :style="scene">
            <InputLayers :items="layout.keys" :active-keys="active" :caps-lock="!!locks?.capsLock" :mouse="mouse" :motion="motion" />
          </div>
        </div>
      </div>
      <div v-if="paused || !pressed.length" class="hint" role="status">
        <StudioIcon :name="paused ? 'paused' : 'captureKey'" />
        {{ paused ? "一時停止中　·　入力表示を解除しました" : "キーを押すか、マウスをクリックしてください" }}
      </div>
      <WorkspaceZoom :percent="percent" @step="stepZoom" @resize="resize" />
    </main>
    <footer>
      <b class="status" :class="{ paused }">{{ state }}</b>
      <div class="states">
        <small v-if="paused">ウィンドウを離れる前の入力は残りません。</small>
        <template v-else>
          <span v-for="code in pressed" :key="code" class="pill">{{ code }}</span>
          <span v-for="lock in lockLabels" :key="lock" class="pill locked">{{ lock }} オン</span>
          <small v-if="!pressed.length && !lockLabels.length">テスト中は編集用のキー操作が停止します。</small>
        </template>
      </div>
      <button class="studio-button details" @click="input.help(true)"><StudioIcon name="focusEye" />入力状態</button>
      <button v-if="paused" class="studio-button primary" @click="input.resume">再開</button>
      <template v-else>
        <button v-if="pressed.length" class="studio-button" @click="input.resume"><StudioIcon name="testReset" />入力待ち</button>
        <button v-else class="studio-button framed" @click="input.demonstrate">押下の見本</button>
        <div class="studio-switch" role="group" aria-label="テスト背景">
          <button :aria-pressed="output" @click="output = true">配信色</button>
          <button :aria-pressed="!output" @click="output = false">合成見本</button>
        </div>
      </template>
    </footer>
  </div>
  <EditorDialog v-if="guide" title="入力テストの見方" :icon="capture" @cancel="returnToTest">
    <div class="studio-group">
      <div class="studio-info"><StudioIcon name="inputKeys" />{{ sample ? "押下の見本" : "入力中" }}<span>{{ pressed.join(" ＋ ") || "なし" }}</span></div>
      <div class="studio-info"><StudioIcon name="activeLock" />ロック状態<span>{{ lockText }}</span></div>
      <div class="studio-info"><StudioIcon name="focusEye" />入力がないとき<span>入力待ち</span></div>
      <div class="studio-info"><StudioIcon name="resume" />フォーカスが外れたとき<span>一時停止</span></div>
      <div class="studio-info"><StudioIcon name="eye" />
        テスト中は編集操作を止め、隠していた項目も表示します。<br />終了すると、元の画面に戻ります。
      </div>
      <small>ロック状態や追加ボタンは、このウィンドウに届いた入力だけを表示します。</small>
    </div>
    <template #footer><ElButton type="primary" @click="returnToTest">テストに戻る</ElButton></template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.test-screen {
  display: grid; grid-template-rows: 68px minmax(0, 1fr) 96px; position: fixed; inset: 0; z-index: 60;
  .exit-test { color: var(--accent); background: var(--soft); }
}
.stage { position: relative; min-height: 0; min-width: 0; }
.viewport {
  width: 100%; height: 100%; overflow: auto; outline: none;
  background: var(--paper) url("@/assets/editor/dots.png") repeat; background-size: 20px;
  scrollbar-width: none; overscroll-behavior: none;
  &.enlarged { scrollbar-width: thin; }
}
.workspace { position: relative; pointer-events: none; }
.caption {
  position: absolute; display: flex; gap: 8px; justify-content: space-between; white-space: nowrap; color: var(--muted);
  span:last-child { overflow: hidden; text-overflow: ellipsis; }
}
.scene {
  position: absolute; overflow: hidden; background: url("@/assets/editor/lake.png") center / cover no-repeat;
  border-radius: 12px; box-shadow: 0 0 0 1px #b9cbe5, 0 6px 16px #162c5010; will-change: transform;
  &.output { background: var(--layout-background-color) var(--layout-background-image) center / 100% 100% no-repeat; }
}
.hint {
  position: absolute; pointer-events: none; top: 12px; left: 50%; transform: translateX(-50%); white-space: nowrap;
  display: flex; align-items: center; gap: 12px; padding: 0 24px; height: 40px; font-weight: 600;
  background: white; box-shadow: 0 4px 16px #162c501a; border-radius: 12px;
}
footer {
  display: flex; padding: 16px 28px; align-items: center; gap: 12px; background: white; border-top: 1px solid var(--line); min-width: 0;
  .status { display: flex; flex: none; align-items: center; font-size: 16px; gap: 12px; }
  .status::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: #249579; }
  .status.paused::before { background: #b68b37; }
  .details { background: var(--paper); }
  .states {
    display: flex; flex: 1; min-width: 0; overflow: auto; align-items: center; gap: 8px;
    small { font-size: 14px; color: var(--muted); }
  }
  .pill { padding: 6px 16px; white-space: nowrap; border-radius: 20px; border: 1px solid var(--edge); }
  .locked { background: var(--soft); color: var(--accent); }
  .studio-switch button { min-height: 32px; padding-inline: 20px; }
  @media (max-width: 1040px) { padding: 12px 20px; gap: 8px; }
}
.studio-info span { margin-left: auto; max-width: 68%; color: var(--muted); text-align: right; overflow-wrap: anywhere; }
</style>
