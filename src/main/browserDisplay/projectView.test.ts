/** Verify the public wire format with representative local-only labels and assets. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { DisplayFrame } from "../../shared/browserDisplay";
import { decoratedLayout, emptyLayout, sampleDecoration } from "../fixtures/editorLayouts.ts";
import { parseLayoutData } from "../validation.ts";
import { createProjector, projectLayout } from "./projectView.ts";

/** Exercise the same legacy layout normalization that runs on start. */
const layoutFixture = () => parseLayoutData(JSON.parse(readFileSync(
  new URL("../../renderer/src/constants/layouts/json/fpsBaseline.json", import.meta.url), "utf8"
)));

/** Start with all keyboard locks off. */
const locks = () => ({ capsLock: false, numLock: false, scrollLock: false, revision: 0 });

test("the layout contains only visible properties, temporary aliases and the used image layers", () => {
  const layout = layoutFixture();
  const key = layout.keys[0];
  const mouse = layout.keys.find(item => item.type === "mouse")!;
  assert.ok(key.type === "key" && key.text);
  key.text.isVisible = false;
  key.text.character = "private label";
  key.images = { keyDefault: "private_image", keyActive: "", keyLocked: "private_unused" };
  const edges = { top: 2, right: 3, bottom: 4, left: 5 };
  const untrustedEdges = { ...edges, path: "/private" };
  key.appearance = { type: "image", nineSlice: { keyDefault: untrustedEdges } };
  mouse.buttonOverlays.left.default = "private_unused";
  const { view, sources, buttons } = projectLayout(layout);
  const first = view.items[0];
  assert.equal(first.type, "key");
  assert.deepEqual(first.appearance?.nineSlice, { keyDefault: edges, keyActive: edges });
  assert.equal(first.images.keyDefault, first.images.keyActive);
  assert.equal(first.text, undefined);
  assert.equal(sources.get("private_image"), first.images.keyDefault);
  assert.equal(sources.has("private_unused"), false);
  assert.ok(sources.has("default_mouse_generated_v1"));
  assert.equal(buttons.size, 5);
  assert.deepEqual(view.assets, [...new Set(sources.values())]);
  assert.doesNotMatch(JSON.stringify(view), /private|escape|codeMap|key-esc|default_mouse|builtin-fps|テンプレート|media:|file:/);
});

test("only visible changes are sent, including both shifts, short taps, chords and Caps Lock", () => {
  const layout = layoutFixture();
  const key = layout.keys[1];
  assert.ok(key.type === "key" && key.text);
  key.text.shift = { isEnabled: true, character: "w", changeOnCapsLock: true };
  layout.keys = [key, { ...key, activationMode: "all", codeMap: ["shift", "W"] }];
  const frames: DisplayFrame[] = [];
  const state = locks();
  const stream = createProjector(layout, new Set(), () => state, frame => frames.push(frame));
  const send = (keycode: number, action: "pressed" | "released" = "pressed") =>
    stream.input({ kind: "key", keycode, action });
  send(16);
  send(16, "released");
  stream.input({ kind: "mouse-move", x: 1000, y: 500 });
  stream.input({ kind: "scroll", direction: "down" });
  assert.deepEqual(frames, [{ lit: [], shifted: [] }]);
  send(17);
  send(17);
  send(17, "released");
  assert.deepEqual(frames.map(frame => frame.lit), [[], [0], []]);
  send(54);
  send(17);
  assert.deepEqual(frames.at(-1), { lit: [0, 1], shifted: [0, 1] });
  send(54, "released");
  assert.deepEqual(frames.at(-1), { lit: [0], shifted: [] });
  send(42);
  assert.deepEqual(frames.at(-1), { lit: [0, 1], shifted: [0, 1] });
  state.capsLock = true;
  send(58);
  assert.deepEqual(frames.at(-1), { lit: [0, 1], shifted: [] });
  stream.dispose();
  send(17, "released");
  assert.deepEqual(frames.at(-1)?.lit, [0, 1]);
});

test("mouse updates expose only visible buttons, scroll directions and motion poses", async t => {
  const layout = layoutFixture();
  const { buttons } = projectLayout(layout);
  const frames: DisplayFrame[] = [];
  const stream = createProjector(layout, buttons, locks, frame => frames.push(frame));
  t.after(stream.dispose);
  for (const button of [1, 2, 3, 4, 5] as const) stream.input({ kind: "mouse-button", button, action: "pressed" });
  stream.input({ kind: "scroll", direction: "up" });
  stream.input({ kind: "scroll", direction: "left" });
  assert.deepEqual(frames.at(-1)?.mouse, { buttons: [1, 2, 3, 4, 5], scrollDirections: ["up", "left"] });
  stream.input({ kind: "mouse-move", x: 8123456, y: -5123456 });
  await delay(4);
  stream.input({ kind: "mouse-move", x: 8123556, y: -5123456 });
  await delay(45);
  assert.ok(frames.some(frame => frame.motion));
  assert.doesNotMatch(JSON.stringify(frames), /"x"|"y"|timestamp|keycode|8123456|5123456/);
  stream.dispose();
  const count = frames.length;
  await delay(125);
  assert.equal(frames.length, count);
});

test("a browser frame keeps the common Shift and label after one side is released", () => {
  const layout = layoutFixture();
  const key = layout.keys[1];
  assert.ok(key.type === "key" && key.text);
  key.text.shift = { isEnabled: true, character: "w", changeOnCapsLock: true };
  layout.keys = ["ShiftLeft", "ShiftRight", "shift"].map(code => ({ ...key, id: code, codeMap: [code] }));
  const frames: DisplayFrame[] = [];
  const stream = createProjector(layout, new Set(), locks, frame => frames.push(frame));
  for (const keycode of [42, 54]) stream.input({ kind: "key", action: "pressed", keycode });
  for (const keycode of [42, 54]) stream.input({ kind: "key", action: "released", keycode });
  assert.deepEqual(frames.slice(-4), [
    { lit: [0, 2], shifted: [0, 1, 2] },
    { lit: [0, 1, 2], shifted: [0, 1, 2] },
    { lit: [1, 2], shifted: [0, 1, 2] },
    { lit: [], shifted: [] }
  ]);
  stream.dispose();
});

test("N11: decorations retain their z-order but never publish names, bindings, IDs or input history", () => {
  const data = decoratedLayout();
  const { view, sources, buttons } = projectLayout(data);
  assert.equal(view.items.length, data.keys.length);
  assert.equal(view.items[0].type, "decoration");
  const decoration = view.items.at(-2);
  assert.deepEqual(decoration, {
    type: "decoration", x: 554, y: 100, width: 108, height: 94, rotation: 0, image: sources.get("private-image")
  });
  assert.equal(sources.get("private-image"), "a0");
  assert.doesNotMatch(JSON.stringify(view), /private|おやすみ|codeMap|qa-game|\.svg/);
  const frames: string[] = [];
  const locks = () => ({ capsLock: false, numLock: false, scrollLock: false, revision: 0 });
  const active = createProjector(data, buttons, locks, frame => frames.push(JSON.stringify(frame.lit)));
  active.input({ kind: "key", action: "pressed", keycode: 17 });
  active.input({ kind: "key", action: "released", keycode: 17 });
  assert.deepEqual(frames, ["[]", "[1]", "[]"]);
  active.dispose();

  const only = { ...emptyLayout(), keys: [sampleDecoration()] };
  const states: DisplayFrame[] = [];
  const projector = createProjector(only, projectLayout(only).buttons, locks, frame => states.push(frame));
  projector.input({ kind: "key", action: "pressed", keycode: 57 });
  projector.input({ kind: "mouse-button", action: "pressed", button: 1 });
  projector.input({ kind: "mouse-move", x: 27, y: 49 });
  assert.deepEqual(states, [{ lit: [], shifted: [] }]);
  projector.dispose();
});
