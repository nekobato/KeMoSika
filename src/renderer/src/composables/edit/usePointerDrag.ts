/** エディタ内で完結するドラッグ。HTML のファイルドロップと操作を分離する。 */
import { onBeforeUnmount } from "vue";

/** クリックと移動を判別し、Esc・ウィンドウ失焦・ポインター中断では確定しない。 */
export const usePointerDrag = () => {
  let tracking: AbortController | undefined;
  let cleanup: (() => void) | undefined;
  let suppressClick = false;

  /** 追跡中の移動を終了し、残ったガイドや見本も消す。 */
  const stop = () => {
    tracking?.abort();
    tracking = undefined;
    cleanup?.();
    cleanup = undefined;
  };
  onBeforeUnmount(stop);

  /** ドラッグ後にブラウザーが発行するクリックで、選択や追加を二重処理しない。 */
  const guardClick = (event: MouseEvent) => {
    if (suppressClick && event.detail !== 0) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
    suppressClick = false;
  };

  /** 移動が成立した時点で捕捉し、指を放した最終位置も取り込む。 */
  const start = (initial: PointerEvent, handlers: {
    move: (event: PointerEvent, first: boolean) => void;
    finish: (event: PointerEvent) => void;
    cancel: () => void;
  }) => {
    const target = initial.currentTarget;
    if (!(target instanceof HTMLElement) || initial.button !== 0 || !initial.isPrimary) return;
    stop();
    suppressClick = false;
    tracking = new AbortController();
    const options = { signal: tracking.signal, capture: true };
    let moved = false;
    /** 閾値を超えたときだけクリックをドラッグに切り替える。 */
    const move = (event: PointerEvent) => {
      if (event.pointerId !== initial.pointerId) return;
      const first = !moved;
      if (first) {
        if (Math.hypot(event.clientX - initial.clientX, event.clientY - initial.clientY) < 4) return;
        if (event.type === "pointermove") target.setPointerCapture(event.pointerId);
        cleanup = handlers.cancel;
        suppressClick = true;
        moved = true;
      }
      handlers.move(event, first);
    };
    window.addEventListener("pointermove", move, options);
    window.addEventListener("pointerup", event => {
      if (event.pointerId !== initial.pointerId) return;
      move(event);
      if (moved) handlers.finish(event);
      stop();
    }, options);
    window.addEventListener("pointercancel", stop, options);
    // 子の入力欄からハンドルにフォーカスが移ったときはドラッグを中断しない。
    window.addEventListener("blur", stop, { signal: tracking.signal });
    window.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      stop();
    }, options);
  };
  return { start, guardClick };
};
