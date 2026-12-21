/** 編集中の1件に限定した履歴と、確定順に書き込む自動保存。 */
import { useManualRefHistory } from "@vueuse/core";
import { ref } from "vue";
import { storageMessage } from "../../../../shared/storageAdvice.ts";
import type { LayoutData } from "@shared/types";

export type SaveStatus = "saved" | "saving" | "failed";

/**
 * JSON として永続化するレイアウトの確定値を履歴と保存で共有する。
 * 描画中の値や別レイアウトへの変更が、送信待ちの内容に混ざるのを防ぐ。
 */
export const useEditSession = (write: (layout: LayoutData) => Promise<unknown>) => {
  const serialized = ref("");
  const history = useManualRefHistory(serialized, { capacity: 50 });
  const status = ref<SaveStatus>("saved");
  const advice = ref<string>();
  const revision = ref(0);
  const pending: string[] = [];
  let currentId: string | undefined;
  let writing: Promise<boolean> | undefined;

  /** 保存が終わったときだけ編集対象を切り替え、新しい履歴の起点を作る。 */
  const begin = (layout?: LayoutData): boolean => {
    if (status.value !== "saved") return false;
    currentId = layout?.id;
    serialized.value = layout ? JSON.stringify(layout) : "";
    history.commit();
    history.clear();
    revision.value++;
    return true;
  };

  /** 失敗したときは最新の完全なスナップショットだけを再試行用に残す。 */
  const drain = (): Promise<boolean> => {
    if (writing) return writing;
    if (!pending.length) return Promise.resolve(true);
    advice.value = undefined;
    status.value = "saving";
    writing = Promise.resolve().then(async () => {
      try {
        while (pending.length) {
          await write(JSON.parse(pending[0]) as LayoutData);
          pending.shift();
        }
        status.value = "saved";
        return true;
      } catch (error) {
        advice.value = storageMessage(error);
        pending.splice(0, pending.length - 1);
        status.value = "failed";
        return false;
      } finally {
        writing = undefined;
      }
    });
    return writing;
  };

  /** 失敗後も編集できるようにし、再試行時に最新版を送る。 */
  const enqueue = (): void => {
    revision.value++;
    if (status.value === "failed") {
      pending[0] = serialized.value;
      return;
    }
    pending.push(serialized.value);
    void drain();
  };

  /** 同じ値の再確定と、古い画面から届いた操作を除外する。 */
  const commit = (layout: LayoutData): boolean => {
    if (layout.id !== currentId) return false;
    const value = JSON.stringify(layout);
    if (value === serialized.value) return false;
    serialized.value = value;
    history.commit();
    enqueue();
    return true;
  };

  /** 通知に記録した操作番号が古ければ、その後の編集を取り消さない。 */
  const restore = (direction: "undo" | "redo", expected = revision.value): LayoutData | undefined => {
    if (expected !== revision.value || !currentId) return;
    if (!(direction === "undo" ? history.canUndo : history.canRedo).value) return;
    history[direction]();
    enqueue();
    return JSON.parse(serialized.value) as LayoutData;
  };

  /** 画面遷移時の待機では、書き込みに失敗した内容を自動で破棄しない。 */
  const flush = (): Promise<boolean> => writing ?? Promise.resolve(status.value === "saved");

  return {
    begin, commit, restore, flush, retry: drain, status, revision, advice,
    canUndo: history.canUndo, canRedo: history.canRedo
  };
};
