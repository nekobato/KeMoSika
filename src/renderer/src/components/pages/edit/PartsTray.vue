<script setup lang="ts">
/** パーツをクリックまたはドラッグして、既存の配置を保ったまま追加する。 */
import { ref } from "vue";
import { usePointerDrag } from "@/composables/edit/usePointerDrag";
import { createMouse } from "@/composables/edit/useEditLayout";
import Mouse from "@/components/Mouse.vue";
import StudioIcon from "./StudioIcon.vue";
const emit = defineEmits<{ place: [type: "key" | "mouse", pointer?: PointerEvent] }>();
const gesture = usePointerDrag();
const ghost = ref<{ x: number; y: number; kind: "key" | "mouse" }>();
const mouse = createMouse({ x: 28, y: 28 });

/** 配置先に見本を追従させ、作業領域内で放した場合だけ追加する。 */
const drag = (event: PointerEvent, kind: "key" | "mouse") => {
  gesture.start(event, {
    move: pointer => { ghost.value = { x: pointer.clientX, y: pointer.clientY, kind }; },
    finish: pointer => emit("place", kind, pointer),
    cancel: () => { ghost.value = undefined; }
  });
};
</script>

<template>
  <div class="parts-tray">
    <button class="studio-button" @click.capture="gesture.guardClick" @dragstart.prevent data-testid="edit-add-key-button"
      @click="emit('place', 'key')" @pointerdown="drag($event, 'key')">
      <span class="illustration"><i class="key-sample" /><StudioIcon name="keyAdd" /></span>キー
    </button>
    <button class="studio-button" @click.capture="gesture.guardClick" @dragstart.prevent data-testid="edit-add-mouse-button"
      @click="emit('place', 'mouse')" @pointerdown="drag($event, 'mouse')">
      <span class="illustration"><Mouse :data="mouse" /></span>マウス
    </button>
    <div v-if="ghost" class="ghost" :style="{ left: ghost.x + 'px', top: ghost.y + 'px' }">
      {{ ghost.kind === "key" ? "A" : "マウス" }}
    </div>
  </div>
</template>

<style scoped lang="scss">
.ghost {
  position: fixed; z-index: 40; pointer-events: none; transform: translate(-50%, -50%);
  display: grid; place-items: center; width: 48px; height: 48px; background: var(--soft);
  color: var(--accent); border: 2px solid var(--accent); border-radius: 8px;
}
.parts-tray {
  height: 148px; padding: 16px 20px; display: flex; align-items: center; gap: 8px; overflow-x: auto;
  button { flex: 1; max-width: 200px; min-width: 116px; height: 112px; flex-direction: column; cursor: grab; touch-action: none; }
  .illustration { position: relative; display: grid; place-items: center; pointer-events: none; width: 56px; height: 56px; }
  .key-sample {
    width: 56px; height: 56px; border: 2px solid #506b87; border-radius: 10px;
    background: linear-gradient(#d9e8f5, #edf5ff); box-shadow: inset 0 -7px #afc9e4, inset 0 0 0 3px white;
  }
  .illustration .studio-icon { position: absolute; bottom: -4px; right: -8px; }
}
</style>
