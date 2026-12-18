<script setup lang="ts">
/** 通常・押下の見本と試着中の値をタブをまたいで維持する。 */
import { ref } from "vue";
import { keyPresets, type KeyStyle } from "@shared/keyStyles";
import StudioIcon from "./StudioIcon.vue";
import StyleSample from "./StyleSample.vue";

defineProps<{ current?: KeyStyle; pressed: boolean }>();
const emit = defineEmits<{ try: [style: KeyStyle]; press: [value: boolean] }>();
const personal = ref(false);
</script>

<template>
  <div class="style-shelf">
    <div class="actions">
      <div class="studio-switch">
        <button :aria-pressed="!personal" @click="personal = false">プリセット</button>
        <button :aria-pressed="personal" @click="personal = true">マイスタイル</button>
      </div>
      <div class="studio-switch states">
        <button :aria-pressed="!pressed" @click="emit('press', false)">通常</button>
        <button :aria-pressed="pressed" @click="emit('press', true)">押したとき</button>
      </div>
    </div>
    <div v-if="!personal" class="styles">
      <button v-for="style in keyPresets" :key="style.id" class="style" :aria-pressed="style.id === current?.id"
        :aria-label="style.name + ' を試着'" @click="emit('try', style)">
        <span :class="style.id">
          <StyleSample :style-data="style" :pressed="pressed" />
          <StudioIcon v-if="style.id === current?.id" name="chosen" />
        </span>
        {{ style.name }}
      </button>
    </div>
    <div v-else class="studio-info empty">保存したマイスタイルはまだありません。</div>
  </div>
</template>

<style scoped lang="scss">
.style-shelf { padding: 12px 24px 16px; display: grid; gap: 12px; }
.actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.studio-switch button { min-width: 108px; min-height: 32px; }
.styles { display: grid; gap: 16px; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.style {
  cursor: pointer; display: grid; gap: 8px; border: 0; padding: 0; border-radius: 12px; min-width: 0;
  background: none; color: var(--ink); font-size: 15px; font-weight: 600;
  > span { display: block; border: 2px solid transparent; position: relative; border-radius: 12px; padding-block: 4px; }
  img { position: absolute; top: 8px; right: 8px; }
  .sky { background: #dfedff; } .night { background: #23385f; } .retro { background: #ffcc8c; } .simple { background: #f5f7fa; }
  &:hover, &[aria-pressed=true] { color: var(--accent); > span { border-color: var(--accent); } }
}
.empty { min-height: 112px; justify-content: center; }
@media (max-height: 700px) {
  .style-shelf { padding-block: 8px; gap: 8px; }
  .style { gap: 4px; > span { padding: 0; } }
  .empty { min-height: 104px; }
}
</style>
