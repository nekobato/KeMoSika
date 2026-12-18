/** 作業領域の大きさや倍率を、履歴に含まれない編集画面の状態として管理する。 */
import { computed, nextTick, ref, watch, type Ref } from "vue";
import { useResizeObserver } from "@vueuse/core";
import type { LayoutData } from "@shared/types";
import { fitCanvas, layoutPoint, viewScroll, zoomSteps, type WorkSurface } from "./viewport";

/** スクロール領域を確保し、パンやズーム後の座標をレイアウト基準に戻す。 */
export const useViewport = (
  preview: Ref<HTMLElement | undefined>,
  layout: Readonly<Ref<LayoutData | undefined>>,
  modern: boolean,
  refresh: () => void
) => {
  const padding = 2400;
  const zoom = ref(1);
  const surface = ref<WorkSurface>(modern ? "white" : "output");
  const fit = ref(modern);
  const view = ref({ width: 0, height: 0 });
  const percent = computed(() => Number((zoom.value * 100).toFixed(1)));
  const enlarged = computed(() => !!layout.value && zoom.value > fitCanvas(view.value, layout.value));
  const canvasStyle = computed(() => ({
    width: ((layout.value?.width ?? 0) * zoom.value + padding * 2) + "px",
    height: ((layout.value?.height ?? 0) * zoom.value + padding * 2) + "px"
  }));
  const placement = computed(() => ({
    left: padding + "px", top: padding + "px", transformOrigin: "top left",
    transform: zoom.value === 1 ? "none" : "scale(" + zoom.value + ")"
  }));

  /** 前の表示中心を取得して、パネルの開閉前後でも同じ部分を表示する。 */
  const center = () => {
    const el = preview.value;
    const frame = view.value;
    if (!el || !frame.width || !frame.height) return;
    return layoutPoint(
      { x: frame.width / 2, y: frame.height / 2 },
      { x: padding - el.scrollLeft, y: padding - el.scrollTop }, zoom.value
    );
  };

  /** 全体表示に戻すときだけ手動パンをリセットする。 */
  const resize = (level?: number, keep = center()) => {
    const el = preview.value;
    const data = layout.value;
    if (!el || !data) return;
    const next = { width: el.clientWidth, height: el.clientHeight };
    if (!next.width || !next.height) return;
    view.value = next;
    fit.value = level === undefined;
    zoom.value = level ?? fitCanvas(next, data);
    const point = keep && !fit.value ? keep : { x: data.width / 2, y: data.height / 2 };
    const scroll = viewScroll(point, next, zoom.value, padding);
    void nextTick(() => {
      if (preview.value !== el) return;
      el.scrollLeft = scroll.x;
      el.scrollTop = scroll.y;
      refresh();
    });
  };

  /** 表示倍率を隣の段階へ動かす。 */
  const stepZoom = (direction: number) => {
    const next = direction > 0
      ? zoomSteps.find(step => step > zoom.value)
      : [...zoomSteps].reverse().find(step => step < zoom.value);
    if (next) resize(next);
  };

  /** ドロップした位置を保存座標に換算する。 */
  const pointAt = (clientX: number, clientY: number) => {
    const bounds = preview.value?.querySelector("#layout-area")?.getBoundingClientRect();
    if (bounds) return layoutPoint({ x: clientX, y: clientY }, bounds, zoom.value);
  };

  useResizeObserver(preview, () => {
    if (modern) resize(fit.value ? undefined : zoom.value);
  });
  watch([() => layout.value?.width, () => layout.value?.height], () => {
    if (fit.value) resize();
  });
  return { zoom, percent, enlarged, surface, canvasStyle, placement, resize, stepZoom, pointAt };
};
