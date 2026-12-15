import { position } from "./geometry";
import { useStore } from "@/store";
import { nanoid } from "nanoid/non-secure";
import type { Ref } from "vue";
import type { LayoutItemData } from "@shared/types";
import { createItemClipboard } from "./itemClipboard";

export const useEditItemByKey = () => {
  const store = useStore();
  const clipboard = createItemClipboard({
    createId: (type) => `${type}-${nanoid()}`
  });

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
        store.removeItems(store.activeLayout.id, selectedIndexes);
        activeKeys.value = [];
        shouldUpdateRect = true;
      }
    }

    // 初期化前の空の履歴は除外し、復元したレイアウトだけを保存する。
    if (commandKey === "z" && hasCommandModifier) {
      const layoutId = store.activeLayout?.id;
      const available = shiftKey ? store.canRedo : store.history.length > 2;
      if (!layoutId || !available) return {};
      activeKeys.value = [];
      if (shiftKey) store.redo();
      else store.undo();
      void store.saveLayout(layoutId);
      return { shouldUpdateRect: true };
    }

    // 移動元の座標が異なる場合も、全選択要素を一度だけ記録する。
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) {
      const axis = key === "ArrowUp" || key === "ArrowDown" ? "y" : "x";
      const move = (key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1) * (shiftKey ? 10 : 1);
      for (const index of selectedIndexes) {
        const item = store.activeLayout.keys[index];
        if (!item) continue;
        const next = position(item[axis] + move);
        if (item[axis] !== next) shouldUpdateRect = true;
        item[axis] = next;
      }
      if (shouldUpdateRect) void store.commitEdits(store.activeLayout.id);
    }

    return { shouldUpdateRect };
  };

  return {
    updateItemByKey
  };
};
