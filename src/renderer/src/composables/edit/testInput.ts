/** 入力テスト専用の購読。フォーカス中に届く入力だけを扱い、配信用の取得や保存に触らない。 */
import { computed, ref, shallowRef } from "vue";
import type { KeyboardLockState } from "@shared/app-api";
import type { MouseButtonCode, ScrollDirection } from "@shared/types";
import { keyboardCodeToInputCode, modifierAliases } from "../../utils/keyCodes.ts";
import { getActiveKeyboardCodes } from "../../utils/keyActivation.ts";
import { codeLabel } from "./keySettings.ts";

type Lock = Exclude<keyof KeyboardLockState, "revision">;
type Locks = Record<Lock, boolean>;
const lockNames: Record<Lock, string> = { capsLock: "Caps Lock", numLock: "Num Lock", scrollLock: "Scroll Lock" };
const buttonLabels: Record<MouseButtonCode, string> = {
  1: "左クリック", 2: "右クリック", 3: "中央クリック", 4: "X1", 5: "X2"
};
const buttonOrder: MouseButtonCode[] = [1, 2, 3, 4, 5];
const noLocks: Locks = { capsLock: false, numLock: false, scrollLock: false };
const modifiers = ["shift", "control", "alt", "meta"] as const;

/** 左、右、中央、戻る、進むの各ビットを配信側のボタン番号に変換する。 */
export const buttonsInMask = (mask: number): MouseButtonCode[] =>
  buttonOrder.filter(code => mask & (1 << (code - 1)));

/** 左右の通知がある修飾キーは保持し、画面を開く前から押されていた分だけ共通指定として扱う。 */
export const testKeyChange = (down: string[], event: KeyboardEvent, pressed: boolean): string[] => {
  const code = keyboardCodeToInputCode(event.code);
  const flags = { shift: event.shiftKey, control: event.ctrlKey, alt: event.altKey, meta: event.metaKey };
  const result = new Set(down);
  if (code && pressed && !event.repeat) result.add(code);
  else if (code && !pressed) result.delete(code);
  for (const common of modifiers) {
    result.delete(common);
    const sides = [...result].filter(value => modifierAliases.get(value) === common);
    if (!flags[common]) {
      for (const side of sides) if (side !== code || !pressed) result.delete(side);
    } else if (!sides.length) result.add(common);
  }
  return [...result];
};

type InputScope = {
  surface: (event: Event) => boolean;
  control: (event: KeyboardEvent) => boolean;
  focused: () => boolean;
  move: (x: number, y: number) => void;
  scroll: (direction: ScrollDirection) => void;
  reset: () => void;
};

/** 入力の開始から解除までを1回の購読にまとめる。見本は実入力の最初の押下で消す。 */
export const createTestInput = (scope: InputScope) => {
  const down = shallowRef<string[]>([]);
  const buttons = shallowRef<MouseButtonCode[]>([]);
  const locks = shallowRef<Locks>();
  const paused = ref(false);
  const sample = ref(false);
  const guide = ref(false);
  const keys = computed(() => sample.value ? ["W", "Space"] : down.value);
  const currentButtons = computed<MouseButtonCode[]>(() => sample.value ? [1] : buttons.value);
  const active = computed(() => getActiveKeyboardCodes(keys.value, locks.value ?? noLocks));
  const labels = computed(() => [...keys.value.map(codeLabel), ...currentButtons.value.map(code => buttonLabels[code])]);
  const lockLabels = computed(() => (Object.keys(lockNames) as Lock[]).filter(key => locks.value?.[key]).map(key => lockNames[key]));
  let subscription: AbortController | undefined;
  const withMeta = new Set<string>();

  /** macOS で文字キーの keyup が届かなくても、次に Meta の解放を確認した時点で関連する押下だけを外す。 */
  const releaseShortcuts = () => {
    if (withMeta.size) {
      down.value = down.value.filter(key => !withMeta.has(key) && key !== "meta" && modifierAliases.get(key) !== "meta");
      withMeta.clear();
    }
  };

  /** 失焦・終了時にはマウスの残像、ホイール、ロックの古い表示も破棄する。 */
  const reset = () => {
    withMeta.clear();
    down.value = [];
    buttons.value = [];
    locks.value = undefined;
    sample.value = false;
    scope.reset();
  };

  /** フォーカスが戻っても、利用者が再開するまで自動で記録しない。 */
  const pause = () => {
    reset();
    paused.value = true;
  };

  /** 実際の入力待ちに戻る。停止中に押されたキーは持ち越さない。 */
  const resume = () => {
    reset();
    paused.value = !scope.focused();
  };

  /** 入力例は実際に出力される入力状態とは分ける。 */
  const demonstrate = () => {
    if (paused.value) return;
    reset();
    sample.value = true;
  };

  /** 説明のために現在の表示を保持し、戻るときは押しっぱなしにしない。 */
  const help = (open: boolean) => {
    guide.value = open;
    if (!open) reset();
  };

  /** ロック状態は通常の押下と別の値として保存する。 */
  const updateLocks = (event: KeyboardEvent | MouseEvent) => {
    const value = {
      capsLock: event.getModifierState("CapsLock"),
      numLock: event.getModifierState("NumLock"),
      scrollLock: event.getModifierState("ScrollLock")
    };
    const old = locks.value;
    if (!old || value.capsLock !== old.capsLock || value.numLock !== old.numLock || value.scrollLock !== old.scrollLock)
      locks.value = value;
  };

  /** Tab と操作欄での確定には既定のキーボード操作を残す。 */
  const keyboard = (event: KeyboardEvent) => {
    if (guide.value || !scope.focused() || event.code === "Tab") return;
    const pressed = event.type === "keydown";
    // 押してから Tab などで操作欄へ移動しても、キーを離した通知は見落とさない。
    if (scope.control(event)) {
      if (pressed || !down.value.length) return;
    } else {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    if (paused.value || event.isComposing) return;
    if (!event.metaKey) releaseShortcuts();
    const code = keyboardCodeToInputCode(event.code);
    if (pressed && !event.repeat && event.metaKey && code && !modifierAliases.has(code) && !down.value.includes(code))
      withMeta.add(code);
    if (pressed) sample.value = false;
    updateLocks(event);
    down.value = testKeyChange(down.value, event, pressed);
  };

  /** ボタンを外で離した場合も解除できるように、移動および解放はウィンドウ全域で監視する。 */
  const mouse = (event: MouseEvent) => {
    if (guide.value || paused.value || !scope.focused()) return;
    if (!event.metaKey) releaseShortcuts();
    const inside = scope.surface(event);
    if (event.type === "mousedown") {
      if (!inside) return;
      event.preventDefault();
      sample.value = false;
      updateLocks(event);
      buttons.value = buttonsInMask(event.buttons);
    } else {
      if (buttons.value.length) buttons.value = buttons.value.filter(code => event.buttons & (1 << (code - 1)));
      if (inside && event.type === "mousemove") scope.move(event.clientX, event.clientY);
    }
  };

  /** 斜め移動は縦・横それぞれ1方向ずつ表示する。 */
  const wheel = (event: WheelEvent) => {
    if (!scope.surface(event) || guide.value || paused.value || !scope.focused()) return;
    event.preventDefault();
    sample.value = false;
    if (event.deltaX) scope.scroll(event.deltaX < 0 ? "left" : "right");
    if (event.deltaY) scope.scroll(event.deltaY < 0 ? "up" : "down");
  };

  /** 二重の開始と終了を許し、解放後には一切のイベントを受け取らない。 */
  const stop = () => {
    subscription?.abort();
    subscription = undefined;
    guide.value = false;
    reset();
  };

  /** Window の入力だけを購読する。配信用のグローバルフックを取得・解放しない。 */
  const start = (target: Pick<Window, "addEventListener">, page: Pick<Document, "addEventListener">) => {
    if (subscription) return;
    subscription = new AbortController();
    const options = { capture: true, signal: subscription.signal };
    target.addEventListener("keydown", keyboard, options);
    target.addEventListener("keyup", keyboard, options);
    target.addEventListener("mousedown", mouse, options);
    target.addEventListener("mouseup", mouse, options);
    target.addEventListener("mousemove", mouse, options);
    target.addEventListener("wheel", wheel, { ...options, passive: false });
    target.addEventListener("blur", pause, { signal: subscription.signal });
    target.addEventListener("pointercancel", pause, options);
    page.addEventListener("visibilitychange", () => { if (!scope.focused()) pause(); }, options);
    resume();
  };

  return { active, locks, lockLabels, labels, currentButtons, paused, sample, guide, resume, demonstrate, help, start, stop };
};
