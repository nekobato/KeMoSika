/** ホームと背景欄から配信用の色だけをコピーする。 */
import { ref } from "vue";

/** 書き込みが終わった色を返し、失敗時は前の成功表示を残さない。 */
export const useBackgroundCopy = (source: () => string) => {
  const copied = ref("");
  const error = ref("");

  /** 前回の通知を閉じる。 */
  const clear = () => { copied.value = error.value = ""; };

  /** OS のクリップボードに色コードを渡す。 */
  const copyColor = async () => {
    const color = source();
    clear();
    if (!color) return;
    try {
      await navigator.clipboard.writeText(color);
      copied.value = color;
    } catch {
      error.value = "コピーできませんでした。背景色の欄から色を選んでコピーしてください。";
    }
  };
  return { copied, error, copyColor, clear };
};
