<script setup lang="ts">
/** パーツをクリックまたはドラッグして、既存の配置を保ったまま追加する。 */
import { createMouse } from "@/composables/edit/useEditLayout";
import Mouse from "@/components/Mouse.vue";
import StudioIcon from "./StudioIcon.vue";
const emit = defineEmits<{ place: [type: "key" | "mouse"] }>();
const mouse = createMouse({ x: 28, y: 28 });

/** ほかのウィンドウからのドロップと区別する。 */
const drag = (event: DragEvent, type: "key" | "mouse") => {
  if (!event.dataTransfer) return;
  event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("application/x-kemosika-part", type);
};
</script>

<template>
  <div class="parts-tray">
    <button class="studio-button" draggable="true" data-testid="edit-add-key-button"
      @click="emit('place', 'key')" @dragstart="drag($event, 'key')">
      <span class="illustration"><i class="key-sample" /><StudioIcon name="keyAdd" /></span>キー
    </button>
    <button class="studio-button" draggable="true" data-testid="edit-add-mouse-button"
      @click="emit('place', 'mouse')" @dragstart="drag($event, 'mouse')">
      <span class="illustration"><Mouse :data="mouse" /></span>マウス
    </button>
  </div>
</template>

<style scoped lang="scss">
.parts-tray {
  height: 148px; padding: 16px 20px; display: flex; align-items: center; gap: 8px; overflow-x: auto;
  button { flex: 1; max-width: 200px; min-width: 116px; height: 112px; flex-direction: column; cursor: grab; }
  .illustration { position: relative; display: grid; place-items: center; pointer-events: none; width: 56px; height: 56px; }
  .key-sample {
    width: 56px; height: 56px; border: 2px solid #506b87; border-radius: 10px;
    background: linear-gradient(#d9e8f5, #edf5ff); box-shadow: inset 0 -7px #afc9e4, inset 0 0 0 3px white;
  }
  .illustration .studio-icon { position: absolute; bottom: -4px; right: -8px; }
}
</style>
