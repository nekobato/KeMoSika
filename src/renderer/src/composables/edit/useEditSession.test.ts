/** H04、H05 の遅延・失敗・レイアウト切替を再現する。 */
import assert from "node:assert/strict";
import test from "node:test";
import type { LayoutData } from "@shared/types";
import { storageAdvice } from "../../../../shared/storageAdvice.ts";
import { useEditSession } from "./useEditSession.ts";

/** キーを持たない編集対象を作る。 */
const sample = (id = "A"): LayoutData => ({
  id, name: id, width: 800, height: 400, background: { color: "#252525", image: "" }, keys: []
});

test("H04: save immutable snapshots in order and drain before switching", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const writes: number[] = [];
  const session = useEditSession(async layout => {
    writes.push(layout.width);
    if (writes.length === 1) await gate;
  });
  const layout = sample();
  session.begin(layout);
  assert.equal(session.commit(layout), false);
  assert.equal(session.commit(sample("B")), false);
  assert.equal(session.canUndo.value, false);
  layout.width++;
  assert.ok(session.commit(layout));
  layout.width++;
  assert.ok(session.commit(layout));
  layout.width++;
  await Promise.resolve();
  assert.deepEqual(writes, [801]);
  const result = session.flush();
  assert.equal(session.begin(sample("B")), false);
  assert.equal(session.status.value, "saving");
  release();
  assert.ok(await result);
  assert.deepEqual(writes, [801, 802]);
  assert.ok(session.begin(sample("B")));
  assert.equal(session.restore("undo"), undefined);
});

test("H04: retry keeps the latest edit without adding to history", async () => {
  const writes: string[] = [];
  const session = useEditSession(async ({ name }) => {
    writes.push(name);
    if (writes.length === 1) throw new Error("disk full");
  });
  session.begin(sample());
  session.commit({ ...sample(), name: "one" });
  session.commit({ ...sample(), name: "two" });
  assert.equal(await session.flush(), false);
  assert.equal(session.status.value, "failed");
  assert.equal(session.begin(), false);
  session.commit({ ...sample(), name: "three" });
  const version = session.revision.value;
  assert.equal(await session.flush(), false);
  assert.ok(await session.retry());
  assert.equal(session.revision.value, version);
  assert.deepEqual(writes, ["one", "three"]);
  assert.equal(session.restore("undo")?.name, "two");
  assert.equal(session.restore("redo")?.name, "three");
  assert.ok(await session.flush());
  assert.deepEqual(writes, ["one", "three", "two", "three"]);
});

test("H05: undo notifications expire on next edit and history is bounded", async () => {
  const session = useEditSession(async () => undefined);
  session.begin(sample());
  session.commit({ ...sample(), width: 100 });
  const token = session.revision.value;
  for (let width = 101; width <= 154; width++) session.commit({ ...sample(), width });
  assert.equal(session.restore("undo", token), undefined);
  for (let width = 153; width >= 104; width--) assert.equal(session.restore("undo")?.width, width);
  assert.equal(session.canUndo.value, false);
  assert.equal(session.canRedo.value, true);
  session.commit(sample());
  assert.equal(session.canRedo.value, false);
  await session.flush();
});

test("H04/N11: show only known recovery actions and clear them after retry", async () => {
  let cause: string | undefined = storageAdvice.decorationImage;
  const session = useEditSession(async () => {
    if (cause) throw new Error("Error invoking remote method 'layout:save': Error: " + cause);
  });
  session.begin(sample());
  session.commit({ ...sample(), width: 815 });
  assert.equal(await session.flush(), false);
  assert.equal(session.advice.value, storageAdvice.decorationImage);
  cause = "unsafe internal path";
  assert.equal(await session.retry(), false);
  assert.equal(session.advice.value, undefined);
  cause = storageAdvice.missingFile;
  assert.equal(await session.retry(), false);
  assert.equal(session.advice.value, storageAdvice.missingFile);
  cause = undefined;
  assert.equal(await session.retry(), true);
  assert.equal(session.advice.value, undefined);
  assert.ok(session.canUndo.value);
});
