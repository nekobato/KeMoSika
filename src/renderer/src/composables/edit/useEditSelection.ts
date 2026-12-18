/** エディタだけに存在する選択、追加の基点、個別操作の対象。 */
import { computed, ref, watch, type Ref } from "vue";
import type { LayoutItemData } from "@shared/types";
import type { LayerSelectionRequest } from "../../utils/layerOrder";
import { selectItem, type SelectionState } from "./selection.ts";

/** ID で追跡し、並べ替え・Undo・削除後に別の項目を誤操作しないようにする。 */
export const useEditSelection = (items: Readonly<Ref<LayoutItemData[]>>) => {
  const selection = ref<SelectionState>({ ids: [] });
  const detailId = ref<string>();
  const hiddenItemIds = ref<string[]>([]);
  const selectedItemIds = computed(() => selection.value.ids);
  const selectedItems = computed(() => {
    const selected = new Set(selectedItemIds.value);
    return items.value.filter(item => selected.has(item.id));
  });
  const detail = computed(() => selectedItems.value.length === 1
    ? selectedItems.value[0]
    : selectedItems.value.find(item => item.id === detailId.value));

  /** 新しい範囲を選ぶ場合は全体操作に戻す。 */
  const selectIds = (ids: string[]) => {
    const requested = new Set(ids);
    const valid = items.value.filter(item => requested.has(item.id)).map(item => item.id);
    selection.value = { ids: valid, anchor: valid[0] };
    detailId.value = undefined;
  };

  /** 押した行と修飾キーから選択の意図を決める。 */
  const select = (request: LayerSelectionRequest) => {
    selection.value = selectItem(items.value, selection.value, request);
    detailId.value = undefined;
  };

  /** 既存のキーボード操作には、選択時点での添字だけを渡す。 */
  const activeKeyIndexes = computed({
    get: () => {
      const selected = new Set(selectedItemIds.value);
      return items.value.flatMap((item, index) => selected.has(item.id) ? [index] : []);
    },
    set: (indexes: number[]) => selectIds(indexes.flatMap(index => items.value[index]?.id ?? []))
  });

  /** 削除後は存在しない項目を外し、順序だけの変更では個別操作の対象を維持する。 */
  watch(() => items.value.map(item => item.id), ids => {
    const valid = new Set(ids);
    const previous = selection.value;
    if (previous.ids.some(id => !valid.has(id))) {
      const kept = previous.ids.filter(id => valid.has(id));
      selection.value = { ids: kept, anchor: kept[0] };
    }
    if (detailId.value && !valid.has(detailId.value)) detailId.value = undefined;
    if (hiddenItemIds.value.some(id => !valid.has(id))) hiddenItemIds.value = hiddenItemIds.value.filter(id => valid.has(id));
  });
  return { activeKeyIndexes, selectedItemIds, selectedItems, detail, detailId, hiddenItemIds, select, selectIds };
};
