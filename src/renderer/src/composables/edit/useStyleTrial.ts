/** 画面の選択を動かさずに、スタイルの試着だけを重ねる。 */
import { computed, onBeforeUnmount, ref, shallowRef, type Ref } from "vue";
import type { LayoutData, LayoutItemData } from "@shared/types";
import type { KeyStyle } from "@shared/keyStyles";
import { canStyle, startTrial, tryStyle, type StyleScope, type StyleTargets } from "./styleTrial";
import { useStore } from "@/store";
import { itemName } from "./selection";

/** 開始・取り消し・確定と、試着を離れる前の確認を一か所で扱う。 */
export const useStyleTrial = (
  layout: Ref<LayoutData | undefined>, selection: Ref<string[]>, detail: Ref<LayoutItemData | undefined>,
  hidden: Ref<string[]>, leave: () => void, notify: (message: string, undo: boolean) => void
) => {
  const store = useStore();
  const scope = shallowRef<StyleTargets>();
  const candidate = shallowRef<KeyStyle>();
  const pressed = ref(false);
  const warning = ref<"empty" | "leave">();
  let pending: Promise<boolean> | undefined;
  let decide: ((answer: boolean) => void) | undefined;

  const ids = computed(() => scope.value ? scope.value[scope.value.scope] : []);
  const label = computed(() => {
    if (scope.value?.scope === "single" && detail.value) return itemName(detail.value) + " だけ";
    return scope.value?.scope === "all" ? "すべてのキー" : "選択中 " + ids.value.length + "個";
  });
  const valid = computed(() => !!scope.value && !!layout.value && canStyle(scope.value, layout.value));
  const trialItems = computed(() => layout.value && scope.value && candidate.value
    ? tryStyle(layout.value, scope.value, candidate.value) : undefined);

  /** 試着を開始できない場合は編集対象を空にしない。 */
  const start = () => {
    if (!layout.value || scope.value) return false;
    const context = startTrial(layout.value, selection.value, detail.value?.id, hidden.value);
    if (!context[context.scope].length) {
      warning.value = "empty";
      return false;
    }
    scope.value = context;
    return true;
  };

  /** ユーザーが明示的に選んだ単位にだけ切り替える。 */
  const range = (next: StyleScope) => {
    if (scope.value?.[next].length) scope.value = { ...scope.value, scope: next };
  };

  /** 遷移が複数回要求されても、確認の結果を一度だけ解決する。 */
  const resolve = (value: boolean) => {
    warning.value = undefined;
    decide?.(value);
    pending = undefined;
    decide = undefined;
  };

  /** 取り消しでは履歴と保存を呼ばず、直前の作業画面を復元する。 */
  const finish = () => {
    scope.value = undefined;
    candidate.value = undefined;
    pressed.value = false;
    leave();
    resolve(true);
  };

  /** クリック時点にも対象を照合し、変更したキーをまとめて1回で確定する。 */
  const apply = () => {
    if (!valid.value || !layout.value || !scope.value || !candidate.value || !trialItems.value) return;
    const message = ids.value.length + "個に「" + candidate.value.name + "」を適用しました";
    const changed = store.updateLayout({ ...layout.value, keys: trialItems.value });
    finish();
    notify(changed ? message : "現在と同じスタイルです", changed);
  };

  /** 他の作業やウィンドウ終了に移るときだけ、適用か取消を確認する。 */
  const beforeLeave = (): boolean | Promise<boolean> => {
    if (!scope.value) return true;
    if (!candidate.value) { finish(); return true; }
    if (pending) return pending;
    warning.value = "leave";
    pending = new Promise<boolean>(done => { decide = done; });
    return pending;
  };

  onBeforeUnmount(() => resolve(false));
  return { scope, ids, label, valid, candidate, pressed, warning, trialItems, start, range, finish, apply, beforeLeave, resolve };
};
