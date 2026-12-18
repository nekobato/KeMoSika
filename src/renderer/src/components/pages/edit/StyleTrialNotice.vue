<script setup lang="ts">
/** 対象外の選択や、試着を離れるときに可能な対応を提示する。 */
import EditorDialog from "./EditorDialog.vue";
import zeroIcon from "@/assets/editor/zeroKeys.svg?url";
import palette from "@/assets/editor/activePalette.svg?url";

defineProps<{ warning: "empty" | "leave"; hasKeys: boolean; count: number; valid: boolean }>();
defineEmits<{ cancel: []; select: []; discard: []; apply: [] }>();
</script>

<template>
  <EditorDialog v-if="warning === 'empty'" title="変更できるキーがありません" :icon="zeroIcon"
    context="対象のキー  0個" @cancel="$emit('cancel')">
    <div class="studio-group">
      <div class="studio-info">{{ hasKeys ? "マウスや飾りを選んでいる場合は、対象のキーを選び直してください。" : "パーツからキーを置いて、もう一度お試しください。" }}</div>
      <ElButton disabled>0個に適用</ElButton>
    </div>
    <template #footer>
      <ElButton text @click="$emit('cancel')">キャンセル</ElButton>
      <ElButton type="primary" @click="$emit('select')">{{ hasKeys ? "キーを選ぶ" : "パーツを開く" }}</ElButton>
    </template>
  </EditorDialog>
  <EditorDialog v-else title="試着中のスタイルを適用しますか？" :icon="palette" @cancel="$emit('cancel')">
    <div v-if="!valid" class="studio-error">対象が変わりました。試着を取り消し、キーを選び直してください。</div>
    <div v-else>試着を取り消すと、{{ count }}個のキーは元の見た目に戻ります。</div>
    <template #footer>
      <ElButton text @click="$emit('cancel')">試着に戻る</ElButton>
      <ElButton @click="$emit('discard')">試着を取り消す</ElButton>
      <ElButton type="primary" :disabled="!valid" @click="$emit('apply')">{{ count }}個に適用</ElButton>
    </template>
  </EditorDialog>
</template>
