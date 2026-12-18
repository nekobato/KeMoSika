/** 画像ダイアログの開始時点の対象と呼び出し元を保持する。 */
import { computed, nextTick, shallowRef, watch, type Ref } from "vue";
import type { LayoutData, LayoutItemData, LayoutItemImage } from "@shared/types";
import { useStore } from "@/store";
import { mouseButtonDefinitions } from "@/utils/mouseButtons";
import { assetName, captureImageRequest, imageTitles, matchesImageRequest, withImage, type ImageRequest, type ImageSlot } from "./imageRequest";
import { itemName } from "./selection";

type OpenLibrary = { target?: ImageRequest; input?: LayoutItemImage; upload: boolean; trigger?: HTMLElement };

/** 画面から離れたタイミングで選択し直した場合は復帰時のフォーカスも奪わない。 */
export const useStudioImages = (layout: Ref<LayoutData | undefined>, detail: Ref<LayoutItemData | undefined>) => {
  const store = useStore();
  const library = shallowRef<OpenLibrary>();
  const request = computed(() => library.value?.target);
  const context = computed(() => {
    const target = request.value;
    if (!target) return layout.value?.name ?? "";
    const name = target.itemId && detail.value ? itemName(detail.value) : layout.value?.name;
    return name + "  /  " + imageTitles[target.slot];
  });
  const button = computed(() => mouseButtonDefinitions.find(({ name }) => name + "Active" === request.value?.slot)?.code);

  /** 用途と対象が一致する場合だけ選択を開始する。 */
  const open = (slot?: ImageSlot, input?: LayoutItemImage) => {
    if (!layout.value || library.value) return;
    const target = slot && captureImageRequest(layout.value, detail.value, slot);
    if (slot && !target) return;
    const trigger = document.activeElement;
    library.value = { target, input, upload: !slot && !input, trigger: trigger instanceof HTMLElement ? trigger : undefined };
  };

  /** 取消後や確定後に元のボタンへ戻す。リストのスクロール位置は維持する。 */
  const close = async () => {
    const trigger = library.value?.trigger;
    library.value = undefined;
    await nextTick();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  };

  /** 確定操作が始まる直前に対象を再確認し、同一画像には履歴を作らない。 */
  const choose = (id: string) => {
    const target = request.value;
    const current = layout.value;
    if (target && current && matchesImageRequest(target, current, detail.value) && id !== target.original) {
      if (target.slot === "background") {
        store.updateLayout({ ...current, background: { ...current.background, image: id } });
      } else if (detail.value) {
        const image = store.images.find(row => row.id === id);
        if (image) store.updateItem(current.id, withImage(detail.value, target.slot, id, assetName(image)));
      }
    }
    void close();
  };

  watch([() => layout.value?.id, () => detail.value?.id], () => {
    if (request.value && !matchesImageRequest(request.value, layout.value, detail.value)) library.value = undefined;
  });
  return { library, request, context, button, open, choose, close };
};
