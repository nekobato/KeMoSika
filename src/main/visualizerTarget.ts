/** 別窓に表示中の保存済みレイアウトだけを更新する。ブラウザ配信の開始時の内容は変更しない。 */
import type { LayoutData } from "../shared/types";
import type { VisualizerStartOptions } from "../shared/app-api";

/** 選択先と最後に反映した寸法だけを保持する。 */
export const createVisualizerTarget = () => {
  let target: VisualizerStartOptions | undefined;

  /** 同じレイアウトで別窓を開き直す場合も、開始時点で保存済みの内容を渡す。 */
  const begin = (request: VisualizerStartOptions, saved: readonly LayoutData[]) => {
    const layout = saved.find(row => row.id === request.layoutId);
    const size = layout ? { width: layout.width, height: layout.height } : request.size;
    target = layout ? { layoutId: layout.id, size } : undefined;
    return { layoutId: request.layoutId, size, layout };
  };

  /** 編集中の試着や他のレイアウトを送らない。寸法が変わったときだけ OS の別窓も変更する。 */
  const saved = (layout: LayoutData) => {
    if (!target || target.layoutId !== layout.id) return;
    const resize = target.size.width !== layout.width || target.size.height !== layout.height;
    if (resize) target.size = { width: layout.width, height: layout.height };
    return { resize, layout };
  };

  /** 非表示後の更新を止める。 */
  const stop = () => { target = undefined; };
  return { begin, saved, stop };
};
