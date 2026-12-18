<script setup lang="ts">
/** パーツをクリックまたはドラッグして、既存の配置を保ったまま追加する。 */
import { ref } from "vue";
import { usePointerDrag } from "@/composables/edit/usePointerDrag";
import { keysInSet, partNames, type Part } from "@/composables/edit/parts";
import { createMouse } from "@/composables/edit/useEditLayout";
import Mouse from "@/components/Mouse.vue";
import StudioIcon from "./StudioIcon.vue";
const emit = defineEmits<{ place: [type: Part, pointer?: PointerEvent]; record: [] }>();
const parts: Part[] = ["key", "wasd", "arrows", "space", "mouse"];
const gesture = usePointerDrag();
const ghost = ref<{ x: number; y: number; kind: Part }>();
const mouse = createMouse({ x: 28, y: 28 });

/** 配置先に見本を追従させ、作業領域内で放した場合だけ追加する。 */
const drag = (event: PointerEvent, kind: Part) => {
  gesture.start(event, {
    move: pointer => { ghost.value = { x: pointer.clientX, y: pointer.clientY, kind }; },
    finish: pointer => emit("place", kind, pointer),
    cancel: () => { ghost.value = undefined; }
  });
};
</script>

<template>
  <div class="parts-tray">
    <button class="studio-button record" @click="emit('record')">
      <span class="illustration"><StudioIcon name="record" /></span>押して追加
    </button>
    <button v-for="part in parts" :key="part" class="studio-button" @click.capture="gesture.guardClick" @dragstart.prevent
      :data-testid="'edit-add-' + part + '-button'" @click="emit('place', part)" @pointerdown="drag($event, part)">
      <span class="illustration" aria-hidden="true">
        <Mouse v-if="part === 'mouse'" :data="mouse" />
        <template v-else-if="part === 'key'"><i class="key-sample" /><StudioIcon class="add" name="keyAdd" /></template>
        <i v-else-if="part === 'space'" class="key-sample wide" />
        <span v-else class="set"><i v-for="[code, label] in keysInSet[part]" :key="code" class="key-sample">{{ label }}</i></span>
      </span>
      {{ partNames[part] }}
    </button>
    <div v-if="ghost" class="ghost" :style="{ left: ghost.x + 'px', top: ghost.y + 'px' }">
      {{ ghost.kind === "key" ? "A" : partNames[ghost.kind] }}
    </div>
  </div>
</template>

<style scoped lang="scss">
.ghost {
  position: fixed; z-index: 40; pointer-events: none; transform: translate(-50%, -50%);
  display: grid; place-items: center; min-width: 48px; padding: 0 8px; height: 48px; background: var(--soft);
  color: var(--accent); border: 2px solid var(--accent); border-radius: 8px;
}
.parts-tray {
  height: 148px; padding: 16px; display: flex; align-items: center; gap: 8px; overflow-x: auto;
  button { flex: 1; max-width: 200px; min-width: 88px; padding-inline: 4px; font-size: 14px; height: 112px; flex-direction: column; cursor: grab; touch-action: none; }
  .record { color: var(--accent); background: var(--soft); cursor: pointer; touch-action: auto; }
  .record + button { margin-left: 16px; }
  .illustration { position: relative; display: grid; grid-template-columns: 100%; place-items: center; pointer-events: none; width: 56px; height: 56px; }
  .key-sample {
    width: 56px; height: 56px; border: 2px solid #506b87; border-radius: 10px;
    background: linear-gradient(#d9e8f5, #edf5ff); box-shadow: inset 0 -7px #afc9e4, inset 0 0 0 3px white;
  }
  .set { display: grid; gap: 4px; grid-template-columns: repeat(3, 24px); }
  .set i {
    display: grid; place-items: center; width: 24px; height: 24px; border-radius: 5px; border-width: 1px;
    font: 700 12px system-ui; box-shadow: inset 0 -4px #afc9e4, inset 0 0 0 2px white;
    &:first-child { grid-column: 2; }
    &:nth-child(2) { grid-column: 1; }
  }
  .wide { width: 100px; height: 40px; }
  .illustration .add { position: absolute; bottom: -4px; right: -8px; }
}
@media (max-width: 1072px) {
  .parts-tray {
    padding-inline: 8px; gap: 4px;
    .record + button { margin-left: 4px; }
    .wide { width: 80px; }
  }
}
</style>
