/** N04・N05 マイスタイルの保存境界、別名、画像だけの移行と失敗時の復元。 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strToU8, zipSync, unzipSync } from "fflate";
import { keyPresets, nextStyleName } from "../shared/keyStyles.ts";
import { checkStyleBounds, decodeStyle, encodeStyle, parseKeyStyle, remapStyle, type StylePackage } from "./style-archive.ts";
import { registerAssets } from "./style-registration.ts";
import { readLayoutImportPackageFromArchive } from "./layout-import.ts";

const fileName = "星空.kemosika-style";
const png = readFileSync("resources/default-images/preset_night_v1.png");
const svg = readFileSync("resources/default-images/default_key_normal.svg");

/** 同じ端末でだけ通用する名前が外に出ないことを確かめる。 */
const source = (): StylePackage => ({
  style: {
    ...keyPresets[2], id: "local-style", images: { keyDefault: "private-normal", keyActive: "private-pressed" }
  },
  assets: new Map([["private-normal", png], ["private-pressed", svg]])
});

test("N05: portable assets and fresh IDs preserve text color and separate edges", () => {
  const local = source();
  const archive = encodeStyle(local);
  assert.deepEqual(Object.keys(unzipSync(archive)).sort(), ["image1.png", "image2.svg", "style.json"]);
  assert.doesNotMatch(new TextDecoder().decode(unzipSync(archive)["style.json"]), /private-|local-style|normalCharacter|codeMap|width|layout/);
  let count = 0;
  const imported = remapStyle(decodeStyle(archive, fileName), "fresh", () => "new" + ++count);
  assert.deepEqual(imported.style, {
    ...local.style, id: "fresh", images: { keyDefault: "new1", keyActive: "new2" }
  });
  assert.deepEqual(Buffer.from(imported.assets.get("new1")!), png);
  assert.deepEqual(Buffer.from(imported.assets.get("new2")!), svg);
  assert.throws(() => readLayoutImportPackageFromArchive(archive, fileName), /マイスタイル/);
  assert.throws(() => decodeStyle(archive, "全体.kemosika-layout"), /ホーム/);
  assert.throws(() => decodeStyle(zipSync({ "layout.json": strToU8("{}") }), fileName), /ホーム/);
});

test("N05: repeated references and inherited pressed image need only one asset", () => {
  const local = source();
  local.style.images.keyActive = local.style.images.keyDefault;
  const same = decodeStyle(encodeStyle(local), fileName);
  assert.equal(same.assets.size, 1);
  assert.equal(same.style.images.keyDefault, same.style.images.keyActive);
  local.style.images.keyActive = "";
  local.style.appearance = { type: "image" };
  const inherited = decodeStyle(encodeStyle(local), fileName);
  assert.equal(inherited.style.images.keyActive, "");
  assert.equal(inherited.assets.size, 1);
  const first = local.style;
  const copies = [first, { ...first, name: first.name + " 2" }];
  assert.equal(nextStyleName(first.name, copies), first.name + " 3");
  assert.equal(nextStyleName(copies[1].name, copies), first.name + " 3");
});

test("N04: reject paths, extra fields, unsupported colors and invalid slice edges", () => {
  const { style } = source();
  for (const patch of [
    { images: { ...style.images, keyActive: "../bad" } }, { codeMap: ["A"] }, { color: "url(test)" }, { name: " " },
    { appearance: { type: "image", extra: 1 } },
    { appearance: { type: "image", nineSlice: { keyDefault: { top: 1.3, bottom: 2, right: 3, left: 4 } } } },
    { appearance: { type: "image", nineSlice: { keyDefault: { top: 2, bottom: 2, right: 3, left: 4, name: "unused" } } } }
  ]) assert.throws(() => parseKeyStyle({ ...style, ...patch }));
  const renders = new Map(Object.values(style.images).map(id => [id, png]));
  checkStyleBounds(style, renders);
  const changed = parseKeyStyle(style);
  changed.appearance.nineSlice!.keyActive!.top = 50;
  assert.throws(() => checkStyleBounds(changed, renders), /1 px/);
});

test("N05: refuse missing, mismatched, oversized, damaged and extra entries before registration", () => {
  const valid = encodeStyle(source());
  const parts = unzipSync(valid);
  const metadata = JSON.parse(new TextDecoder().decode(parts["style.json"]));
  const corrupt = Uint8Array.from(png);
  corrupt[50] ^= 255;
  const invalid: Record<string, Uint8Array>[] = [
    { "style.json": parts["style.json"] },
    { ...parts, "image1.png": corrupt },
    { ...parts, "style.json": strToU8(JSON.stringify({ ...metadata, version: 6 })) },
    { ...parts, "../hidden": png },
    { ...parts, "style.json": new Uint8Array(16385) },
    { ...parts, "style.json": strToU8("{") },
    { ...parts, "image2.svg": png }
  ];
  for (const entries of invalid) {
    assert.throws(() => decodeStyle(zipSync(entries, { level: 0 }), fileName));
  }
  assert.throws(() => decodeStyle(valid.slice(0, -7), fileName));
  assert.throws(() => encodeStyle({ ...source(), assets: new Map() }));
});

test("N05: failure at either asset or the final config write preserves existing files", () => {
  for (let fail = 0; fail < 3; fail++) {
    const files = new Set(["existing.png"]);
    let step = 0;
    assert.throws(() => registerAssets(source(), name => {
      if (fail === step++) throw new Error("write failure");
      files.add(name);
      return () => { files.delete(name); };
    }, () => { throw new Error("config failure"); }), /failure/);
    assert.deepEqual([...files], ["existing.png"]);
  }
  registerAssets(source(), () => () => {}, rows => {
    assert.deepEqual(rows.map(row => row.fileName), ["private-normal.png", "private-pressed.svg"]);
  });
});
