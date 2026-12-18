/** エディタの選択とクリップボードに対してキーボード操作を行う。 */
import { position } from "./geometry";
import { useStore } from "@/store";
import { nanoid } from "nanoid/non-secure";
import type { Ref } from "vue";
import type { LayoutItemData } from "@shared/types";
import { createItemClipboard } from "./itemClipboard";

/** クリップボードを編集画面の生存期間に限定する。 */
export const useEditItemByKey = () => {
  const store = useStore();
  const clipboard = createItemClipboard({
    createId: (type) => `${type}-${nanoid()}`
  });

  /** 操作を1回で確定し、必要な場合に選択枠の更新を求める。 */
  const updateItemByKey = (
    {
      key,
      shiftKey,
      ctrlKey,
      metaKey
    }: {
      key: string;
      shiftKey: boolean;
      ctrlKey: boolean;
      metaKey: boolean;
    },
    activeKeys: Ref<number[]>
  ) => {
    let shouldUpdateRect = false;
    const selectedIndexes = activeKeys.value;
    const commandKey = key.toLowerCase();
    const hasCommandModifier = ctrlKey || metaKey;

    // copy
    if (commandKey === "c" && hasCommandModifier && !shiftKey) {
      const activeLayout = store.activeLayout;
      if (!activeLayout || selectedIndexes.length === 0) return {};

      const selectedItems = [...new Set(selectedIndexes)]
        .sort((left, right) => left - right)
        .map((index) => activeLayout.keys[index])
        .filter((item): item is LayoutItemData => Boolean(item));

      if (selectedItems.length > 0) clipboard.copy(selectedItems);
      return {};
    }

    // paste
    if (commandKey === "v" && hasCommandModifier && !shiftKey) {
      const activeLayout = store.activeLayout;
      if (!activeLayout) return {};

      const pastedItems = clipboard.paste();
      if (pastedItems.length === 0) return {};

      const firstPastedIndex = activeLayout.keys.length;
      void store.addItems(activeLayout.id, pastedItems);
      activeKeys.value = pastedItems.map(
        (_, index) => firstPastedIndex + index
      );
      return { shouldUpdateRect: true };
    }

    // delete key
    if (key === "Delete" || key === "Backspace") {
      if (selectedIndexes.length > 0 && store.activeLayout) {
        const layout = store.activeLayout;
        const ids = selectedIndexes.map(index => layout.keys[index]?.id);
        if (!store.removeItems(layout.id, ids)) return {};
        activeKeys.value = [];
        shouldUpdateRect = true;
      }
    }

    // ボタンと同じ可否判定・復元・保存処理を通す。
    if (commandKey === "z" && hasCommandModifier) {
      if (!(shiftKey ? store.redo() : store.undo())) return {};
      activeKeys.value = [];
      return { shouldUpdateRect: true };
    }

    // 移動元の座標が異なる場合も、全選択要素を一度だけ記録する。
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) {
      const layout = store.activeLayout;
      if (!layout) return {};
      const axis = key === "ArrowUp" || key === "ArrowDown" ? "y" : "x";
      const move = (key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1) * (shiftKey ? 10 : 1);
      for (const index of selectedIndexes) {
        const item = layout.keys[index];
        if (!item) continue;
        const next = position(item[axis] + move);
        if (item[axis] !== next) shouldUpdateRect = true;
        item[axis] = next;
      }
      if (shouldUpdateRect) void store.commitEdits(layout.id);
    }

    return { shouldUpdateRect };
  };

  return {
    updateItemByKey
  };
};
