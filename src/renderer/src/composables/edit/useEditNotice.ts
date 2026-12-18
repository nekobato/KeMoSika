/** 直前の操作にだけ対応する取り消し用の通知。 */
import { onBeforeUnmount, ref, watch } from "vue";
import { useStore } from "@/store";

/** 次の確定やレイアウト切替で、前の変更の取り消しを無効にする。 */
export const useEditNotice = (select: (ids: string[]) => void) => {
  const store = useStore();
  const notice = ref<{ text: string; revision?: number; ids?: string[]; removed?: boolean }>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** 再表示前に前のタイマーを解除する。 */
  const dismiss = () => {
    clearTimeout(timer);
    notice.value = undefined;
  };
  /** 削除だけは明示的に閉じるまで復元の入口を残す。 */
  const notify = (text: string, undoable = true, ids?: string[], removed = false) => {
    dismiss();
    notice.value = { text, revision: undoable ? store.revision : undefined, ids, removed };
    if (!removed) timer = setTimeout(dismiss, 5000);
  };
  /** 通知の世代を照合し、復元した ID を選択する。 */
  const undoNotice = () => {
    const previous = notice.value;
    if (previous?.revision !== undefined && store.undo(previous.revision) && previous.ids) select(previous.ids);
    dismiss();
  };
  watch(() => store.revision, dismiss, { flush: "sync" });
  onBeforeUnmount(dismiss);
  return { notice, dismiss, notify, undoNotice };
};
