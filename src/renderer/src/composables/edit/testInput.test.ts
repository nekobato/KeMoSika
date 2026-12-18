/** N10。配信用の利用者と編集状態を変更せず、ウィンドウ内の入力だけを追跡する。 */
import test from "node:test";
import assert from "node:assert/strict";
import { getEventListeners } from "node:events";
import { gameLayout } from "../../../../main/fixtures/editorLayouts.ts";
import { useEditSession } from "./useEditSession.ts";
import { buttonsInMask, createTestInput } from "./testInput.ts";
import { isKeyboardKeyActive } from "../../utils/keyActivation.ts";

/** キー・ボタン・ロックの組み合わせを EventTarget に配送する。 */
const harness = () => {
  let focused = true;
  let inside = true;
  const motion: string[] = [];
  const target = new EventTarget();
  const page = new EventTarget();
  const input = createTestInput({
    surface: () => inside, focused: () => focused, control: event => event.key === "control-target",
    reset: () => { motion.length = 0; },
    scroll: direction => motion.push(direction),
    move: (x, y) => motion.push([x, y].join(","))
  });
  /** 画面の購読を開始する。 */
  const start = () => input.start(target, page);
  /** テストで実際に使用するプロパティだけを渡す。 */
  const send = (name: string, code = "", options: Record<string, unknown> = {}) => target.dispatchEvent(Object.assign(
    new Event(name, { cancelable: true }),
    { code, buttons: 0, getModifierState: () => false }, options
  ));
  start();
  return {
    input, motion, target, page, send, start,
    focus: (value: boolean) => { focused = value; },
    surface: (value: boolean) => { inside = value; }
  };
};

test("N10: W, Space and left click, independent releases and lock labels", () => {
  const { input, send, surface } = harness();
  const labels = input.labels;
  assert.deepEqual(labels.value, []);
  send("keydown", "KeyW");
  send("keydown", "KeyW", { repeat: true });
  send("keydown", "Space");
  send("mousedown", "", { buttons: 1 });
  assert.deepEqual(labels.value, ["W", "Space", "左クリック"]);
  assert.equal(isKeyboardKeyActive(["W", "Space"], input.active.value, "all"), true);
  send("keyup", "KeyW");
  assert.deepEqual(labels.value, ["Space", "左クリック"]);
  assert.equal(isKeyboardKeyActive(["W", "Space"], input.active.value, "all"), false);
  surface(false);
  send("mouseup");
  send("mousedown", "", { buttons: 1 });
  send("keyup", "Space", { getModifierState: (name: string) => name === "CapsLock" });
  assert.deepEqual(labels.value, []);
  assert.deepEqual(input.lockLabels.value, ["Caps Lock"]);
  assert.deepEqual(input.active.value, ["capslock"]);
  input.stop();
});

test("N10/K03: both shifts can be released independently, including preheld modifiers", () => {
  const { input, send } = harness();
  send("keydown", "ShiftRight", { shiftKey: true });
  send("keydown", "ShiftLeft", { shiftKey: true });
  send("keyup", "ShiftLeft", { shiftKey: true });
  assert.deepEqual(input.active.value, ["ShiftRight", "shift"]);
  send("keyup", "ShiftRight");
  assert.deepEqual(input.active.value, []);
  send("keydown", "Space", { shiftKey: true });
  assert.ok(isKeyboardKeyActive(["shift", "space"], input.active.value, "all"));
  assert.ok(!isKeyboardKeyActive(["ShiftLeft"], input.active.value));
  input.stop();
});

test("N10/M04: DOM button masks and perpendicular wheel directions are isolated from controls", () => {
  assert.deepEqual(buttonsInMask(31), [1, 2, 3, 4, 5]);
  assert.deepEqual(buttonsInMask(26), [2, 4, 5]);
  const { input, send, motion, surface } = harness();
  send("mousedown", "", { buttons: 31 });
  send("mouseup", "", { buttons: 26 });
  assert.deepEqual(input.labels.value, ["右クリック", "X1", "X2"]);
  send("mousemove", "", { clientX: 1, clientY: 3, buttons: 10 });
  assert.deepEqual(input.currentButtons.value, [2, 4]);
  assert.equal(send("wheel", "", { deltaX: -2, deltaY: 1 }), false);
  surface(false);
  assert.equal(send("wheel", "", { deltaX: 1, deltaY: -1 }), true);
  assert.deepEqual(motion, ["1,3", "left", "down"]);
  send("pointercancel");
  assert.deepEqual(motion, []);
  assert.deepEqual(input.labels.value, []);
  input.stop();
});

test("N10: blur, hidden tab, help and sample clear stale state and require a deliberate resume", () => {
  const { input, send, focus, page } = harness();
  input.demonstrate();
  assert.deepEqual(input.labels.value, ["W", "Space", "左クリック"]);
  send("keydown", "KeyS");
  assert.deepEqual(input.labels.value, ["S"]);
  input.help(true);
  send("keydown", "KeyA");
  assert.deepEqual(input.labels.value, ["S"]);
  input.help(false);
  assert.deepEqual(input.labels.value, []);
  send("keydown", "KeyW");
  send("mousedown", "", { buttons: 3 });
  focus(false);
  send("blur");
  assert.equal(input.paused.value, true);
  assert.deepEqual(input.labels.value, []);
  input.resume();
  assert.equal(input.paused.value, true);
  focus(true);
  send("keydown", "KeyD");
  assert.deepEqual(input.labels.value, []);
  input.resume();
  send("keydown", "KeyD", { repeat: true });
  assert.deepEqual(input.labels.value, []);
  send("keydown", "KeyD");
  assert.deepEqual(input.labels.value, ["D"]);
  focus(false);
  page.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(input.active.value, []);
  input.stop();
});

test("N10: one subscription per visit, shortcuts cannot reach the editor or create a save", async () => {
  const { input, send, start, target, page } = harness();
  const layout = gameLayout();
  let writes = 0;
  const session = useEditSession(async () => { writes++; });
  session.begin(layout);
  const types = ["keydown", "keyup", "mousedown", "mouseup", "mousemove", "wheel", "pointercancel", "blur"];
  start();
  for (const type of types) assert.equal(getEventListeners(target, type).length, 1);
  const control = new AbortController();
  target.addEventListener("keydown", () => {
    layout.keys.pop();
    session.commit(layout);
  }, { signal: control.signal });
  for (const code of ["Delete", "ArrowLeft", "KeyZ"]) {
    assert.equal(send("keydown", code, { metaKey: code === "KeyZ" }), false);
    send("keyup", code);
  }
  control.abort();
  input.stop();
  input.stop();
  assert.deepEqual(layout, gameLayout());
  assert.equal(session.canUndo.value, false);
  await session.flush();
  assert.equal(writes, 0);
  for (const type of types) assert.equal(getEventListeners(target, type).length, 0);
  assert.equal(getEventListeners(page, "visibilitychange").length, 0);
  send("keydown", "KeyW");
  assert.deepEqual(input.active.value, []);
  start();
  assert.equal(getEventListeners(target, "keydown").length, 1);
  assert.deepEqual(input.labels.value, []);
  input.stop();
});

test("N10: a missing keyup after Cmd+Z does not leave Z on or release an unrelated held W", () => {
  const { input, send } = harness();
  send("keydown", "KeyW");
  send("keydown", "KeyZ", { metaKey: true });
  assert.ok(input.active.value.includes("Z"));
  send("keydown", "Space");
  assert.deepEqual(input.active.value, ["W", "Space"]);
  send("keydown", "KeyZ", { metaKey: true });
  send("mousemove", "", { clientX: 0, clientY: 0 });
  assert.deepEqual(input.active.value, ["W", "Space"]);
  input.stop();
});

test("N10: a key released over a focused control is cleared without blocking control navigation", () => {
  const { input, send } = harness();
  const control = { key: "control-target" };
  send("keydown", "Space");
  assert.equal(send("keydown", "Tab"), true);
  assert.equal(send("keyup", "Space", control), true);
  assert.deepEqual(input.active.value, []);
  assert.equal(send("keydown", "Enter", control), true);
  assert.deepEqual(input.labels.value, []);
  input.stop();
});
