/** 完了、レイアウト切替、ウィンドウ終了で共通の保存待ち。 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
import { useStore } from "@/store";

/** 保存失敗時は同じ編集セッションに戻し、再試行に成功したときだけ元の操作を続行する。 */
export const useEditorExit = (canLeave: () => boolean | Promise<boolean> = () => true) => {
  const store = useStore();
  const showSave = ref(false);
  let decision: Promise<boolean> | undefined;
  let resolve: ((allowed: boolean) => void) | undefined;
  let unsubscribe: (() => void) | undefined;

  /** 編集を続ける場合は、既に送った保存要求の結果も待ち続ける。 */
  const finish = (allowed: boolean) => {
    showSave.value = false;
    resolve?.(allowed);
    decision = undefined;
    resolve = undefined;
  };

  /** 未確定の入力を先に確定し、失敗中の移動要求は再試行か取消まで保留する。 */
  const awaitSave = async (): Promise<boolean> => {
    if (!(await canLeave())) return false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await nextTick();
    if (decision) return decision;
    if (store.saveStatus === "saved") return true;

    showSave.value = true;
    const pending = new Promise<boolean>(done => { resolve = done; });
    decision = pending;
    if (store.saveStatus === "saving") {
      void store.flush().then(saved => {
        if (saved && decision === pending) finish(true);
      });
    }
    return pending;
  };

  /** 単なる自動保存失敗では、再試行後もその場で編集を続ける。 */
  const retrySave = async () => {
    if (await store.retry()) finish(true);
  };

  watch(() => store.saveStatus, state => {
    if (state === "failed") showSave.value = true;
  });

  onBeforeRouteLeave(awaitSave);
  onBeforeRouteUpdate(awaitSave);
  onMounted(() => {
    unsubscribe = window.kemosikaApi.onEditorCloseRequest(async () => {
      await window.kemosikaApi.confirmEditorClose(await awaitSave());
    });
    void window.kemosikaApi.guardEditorClose(true);
  });
  onBeforeUnmount(() => {
    finish(false);
    unsubscribe?.();
    void window.kemosikaApi.guardEditorClose(false);
    store.endEdit();
  });

  return { showSave, retrySave, cancelLeave: () => finish(false), awaitSave };
};
