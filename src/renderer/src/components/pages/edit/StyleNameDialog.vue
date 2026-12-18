<script setup lang="ts">
/** 保存・複製・読み込みで既存の名前を上書きせず、別名を確認する。 */
import { computed, provide, ref } from "vue";
import { displayImageKey, useDisplayImage } from "@/composables/visualizer/useDisplayImage";
import { maxStyleName, nextStyleName, type KeyStyle } from "@shared/keyStyles";
import EditorDialog from "./EditorDialog.vue";
import StyleSample from "./StyleSample.vue";
import copy from "@/assets/editor/duplicate.svg?url";

const props = defineProps<{
  styleData: KeyStyle; styles: KeyStyle[]; preview?: Record<string, string>;
  busy: boolean; duplicate?: boolean; error?: string;
}>();
const emit = defineEmits<{ cancel: []; save: [name: string] }>();
const original = useDisplayImage();
provide(displayImageKey, id => props.preview?.[id] ?? original(id));
const name = ref(nextStyleName(props.styleData.name, props.styles));
const exists = computed(() => props.styles.some(item => item.name === name.value.trim()));
const valid = computed(() => name.value.trim() && !exists.value && !props.busy);
</script>

<template>
  <EditorDialog :title="duplicate ? 'スタイルを複製' : 'スタイル名を変更'" :busy="busy" :icon="copy"
    :context="duplicate ? styleData.name : '同じ名前が使われています'" @cancel="emit('cancel')">
    <div class="studio-group">
      <div class="studio-info"><StyleSample :style-data="styleData" wide /></div>
      <label for="style-alias">新しいスタイル名</label>
      <label class="studio-field">
        <input id="style-alias" v-model="name" :maxlength="maxStyleName" :aria-invalid="exists"
          @keydown.enter="!$event.isComposing && valid && emit('save', name.trim())" />
      </label>
      <div v-if="error || exists" class="studio-error" role="alert">{{ error || 'この名前はすでに使われています。' }}</div>
      <div v-else class="message">元の「{{ styleData.name }}」は残ります。</div>
    </div>
    <template #footer>
      <ElButton text :disabled="busy" @click="emit('cancel')">キャンセル</ElButton>
      <ElButton type="primary" :loading="busy" :disabled="!valid" @click="emit('save',name.trim())">別名で保存</ElButton>
    </template>
  </EditorDialog>
</template>

<style scoped lang="scss">
.message { text-align: center; color: var(--muted); overflow-wrap: anywhere; }
</style>
