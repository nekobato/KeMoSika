/** N11。旧版での上書き、保存途中の終了、素材の参照切れを別々に検証する。 */
import test from "node:test";
import assert from "node:assert/strict";
import { decoratedLayout, emptyLayout, gameLayout, layeredLayout, sampleDecoration } from "./fixtures/editorLayouts.ts";
import { parseLayoutData } from "./validation.ts";
import { assertDecorationImages, joinLayouts, persistLayouts, type CompatibleConfig, type DecorationFile } from "./layoutStorage.ts";
import type { LayoutData } from "../shared/types";

/** 各ファイルへの書き込みが成功するまで、以前の値を維持する。 */
const harness = () => {
  let config: CompatibleConfig = { layouts: [emptyLayout(), gameLayout(), layeredLayout()], images: [] };
  let file: DecorationFile = { version: 4, entries: [] };
  let revision = 0;
  const writes: string[] = [];
  /** 1回の保存が中断した場合も、ディスクの値だけで復旧できるかを調べる。 */
  const save = (layouts: LayoutData[], fail = -1) => {
    writes.length = 0;
    persistLayouts(config, file, { images: config.images, layouts }, {
      compatible: data => {
        if (writes.push("common") === fail) throw Error("common");
        config = structuredClone(data);
      },
      decorations: data => {
        if (writes.push("v4") === fail) throw Error("v4");
        file = structuredClone(data);
      },
      revision: () => String(++revision)
    });
  };
  return {
    save, writes,
    disk: () => ({ config, file }),
    read: () => joinLayouts(structuredClone(config), structuredClone(file)),
    legacy: (layouts: LayoutData[]) => { config = { layouts, images: [] }; }
  };
};

test("N11: a pre-v4 app can edit its own layouts and cannot rewrite the decorated original", () => {
  const { read, save, disk, legacy, writes } = harness();
  save(read());
  assert.deepEqual(writes, ["common"]);
  const decorated = decoratedLayout();
  save([emptyLayout(), decorated, layeredLayout()]);
  assert.deepEqual(disk().config.layouts, [emptyLayout(), layeredLayout()]);
  assert.deepEqual(read(), [emptyLayout(), decorated, layeredLayout()]);
  legacy([{ ...emptyLayout(), name: "旧版で編集" }, layeredLayout()]);
  assert.deepEqual(read()[1], decorated);
  assert.equal(read()[0].name, "旧版で編集");
  const moved = read();
  moved[1].keys[0].x++;
  save(moved);
  assert.deepEqual(writes, ["v4", "common", "v4"]);
  assert.ok(disk().config.decorationRevision);
  assert.deepEqual(read(), moved);
  moved[1].keys[0].y++;
  save(moved);
  assert.deepEqual(writes, ["v4"]);
  assert.deepEqual(read(), moved);
  save([gameLayout(), layeredLayout()]);
  assert.deepEqual(read(), [gameLayout(), layeredLayout()]);
  assert.equal(disk().file.entries.length, 0);
  assert.deepEqual(disk().config.layouts, read());
});

test("N11: interrupted writes before and after the commit preserve the entire old or new layout", () => {
  const next = [emptyLayout(), decoratedLayout(), layeredLayout()];
  for (const fail of [1, 2]) {
    const { read, save } = harness();
    const before = read();
    assert.throws(() => save(next, fail));
    assert.deepEqual(read(), before);
    save(next);
    assert.deepEqual(read(), next);
    assert.throws(() => save(before, fail));
    assert.deepEqual(read(), next);
    save(before);
    assert.deepEqual(read(), before);
  }
  const { save, read, disk } = harness();
  save(next, 3);
  assert.deepEqual(read(), next);
  const { config, file } = disk();
  assert.equal(config.decorationRevision, file.pending?.revision);
  save([next[1]]);
  assert.deepEqual(read(), [next[1]]);
  assert.equal(disk().file.pending, undefined);
});

test("N11: first decorated addition and last removal also commit with unchanged plain layouts", () => {
  const { read, save, disk, writes } = harness();
  const plain = read();
  const next = [...plain, { ...decoratedLayout(), id: "imported" }];
  assert.throws(() => save(next, 2));
  assert.deepEqual(read(), plain);
  save(next);
  assert.deepEqual(writes, ["v4", "common", "v4"]);
  assert.ok(disk().config.decorationRevision);
  assert.throws(() => joinLayouts(disk().config, { version: 4, entries: [] }), /保存ファイル/);
  assert.throws(() => save(plain, 2));
  assert.deepEqual(read(), next);
  save(plain, 3);
  assert.equal(disk().config.decorationRevision, "");
  assert.deepEqual(read(), plain);
  save(plain);
  assert.deepEqual(read(), plain);
  assert.deepEqual(joinLayouts(disk().config, { version: 4, entries: [] }), plain);
  save(next);
  assert.deepEqual(read(), next);
});

test("N11: sidecar rejects conflicting IDs, new formats and missing decoration references", () => {
  const { save, disk } = harness();
  save([decoratedLayout()]);
  const { config, file } = disk();
  assert.throws(() => joinLayouts({ ...config, layouts: [gameLayout()] }, file), /一致/);
  assert.throws(() => joinLayouts(config, { ...file, version: 5 } as unknown as DecorationFile), /対応/);
  const images = [{ id: "private-image", fileName: "stored.svg" }];
  assert.throws(() => assertDecorationImages(decoratedLayout(), [], () => true), /画像/);
  assert.throws(() => assertDecorationImages(decoratedLayout(), images, () => false), /画像/);
  let reads = 0;
  assertDecorationImages(decoratedLayout(), images, name => { reads++; return name === "stored.svg"; });
  assert.equal(reads, 1);
});

test("N11: invalid, duplicate or interactive decoration data cannot be imported", () => {
  const model = gameLayout();
  for (const patch of [
    { image: "../test" }, { image: "" }, { image: null }, { name: " " }, { width: 0 }, { x: Infinity },
    { rotation: 361 }, { id: model.keys[0].id }, { codeMap: ["W"] }, { type: "future" }, { hidden: true }
  ]) {
    assert.throws(() => parseLayoutData({ ...model, keys: [...model.keys, { ...sampleDecoration(), ...patch }] }));
  }
  assert.deepEqual(parseLayoutData(decoratedLayout()), decoratedLayout());
});
