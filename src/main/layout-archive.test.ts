import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { LayoutData } from "@shared/types";
import { assertStoredImageData, isSvgImageData } from "./image-data.ts";
import { decoratedLayout } from "./fixtures/editorLayouts.ts";
import { writeLayoutExportArchive } from "./layout-export.ts";
import {
  prepareLayoutImport,
  readLayoutImportPackageFromPath,
  readLayoutImportPackageFromArchive
} from "./layout-import.ts";

const svg = strToU8('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20" fill="red"/></svg>');
const layout: LayoutData = {
  id: "layout", name: "Mixed images", width: 800, height: 400,
  background: { color: "#252525", image: "" },
  keys: [{
    id: "key", type: "key", codeMap: ["A"], x: 0, y: 0, width: 48, height: 48, rotation: 0,
    images: { keyDefault: "normal", keyActive: "pressed", keyLocked: "" },
    text: { isVisible: true, normalCharacter: "A", size: 24, color: "#71d4fe" }
  }]
};

test("PNG and SVG archives preserve original vector bytes and remap image IDs", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "kemosika-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const png = await readFile("resources/default-images/key_default.png");
  await writeFile(path.join(root, "normal.png"), png);
  await writeFile(path.join(root, "pressed.svg"), svg);
  const outputPath = path.join(root, "layout.kemosika-layout");
  const result = await writeLayoutExportArchive({
    layout, imageDirectory: root, outputPath,
    images: [{ id: "normal", fileName: "normal.png" }, { id: "pressed", fileName: "pressed.svg" }]
  });
  assert.equal(result.imageCount, 2);

  const bytes = await readFile(outputPath);
  const source = readLayoutImportPackageFromArchive(bytes, "layout.kemosika-layout");
  assert.deepEqual(source.images.find((image) => image.id === "pressed")?.data, svg);
  let nextId = 0;
  const prepared = prepareLayoutImport({ sourcePackage: source, existingLayouts: [], createId: () => `fresh-${++nextId}` });
  assert.notEqual(prepared.layout.id, layout.id);
  assert.equal(prepared.layout.keys[0].type, "key");
  if (prepared.layout.keys[0].type === "key") {
    assert.equal(prepared.layout.keys[0].images.keyDefault, "fresh-1");
    assert.equal(prepared.layout.keys[0].images.keyActive, "fresh-2");
  }
  assert.deepEqual(prepared.images[1].data, svg);

  const entries = unzipSync(bytes);
  const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
  assert.equal(manifest.schemaVersion, 2);
  assert.equal(manifest.files.images[1].path, "images/pressed.svg");

  entries["images/pressed.svg"] = strToU8("<html>not an SVG</html>");
  assert.throws(() => readLayoutImportPackageFromArchive(zipSync(entries), "layout.zip"), /有効な PNG または SVG/);
  entries["images/pressed.svg"] = svg;
  manifest.files.images[1].path = "images/../secret.svg";
  entries["manifest.json"] = strToU8(JSON.stringify(manifest));
  assert.throws(() => readLayoutImportPackageFromArchive(zipSync(entries), "layout.zip"), /パスが不正/);
});

test("continues to import version-1 PNG layout archives", async () => {
  const png = await readFile("resources/default-images/key_default.png");
  const legacy = structuredClone(layout);
  assert.ok(legacy.keys[0].type === "key");
  legacy.keys[0].images.keyActive = "";
  const manifest = {
    app: "KeMoSika", schemaVersion: 1, layout: { itemCount: 1 },
    files: { layout: "layout.json", images: [{ id: "normal", fileName: "normal.png", path: "images/normal.png" }] }
  };
  const bytes = zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest)),
    "layout.json": strToU8(JSON.stringify(legacy)),
    "images/normal.png": png
  });
  assert.equal(readLayoutImportPackageFromArchive(bytes, "legacy.zip").images[0].fileName, "normal.png");
});

test("imports an older pressed-only image without requiring the new bundled normal image", async () => {
  const png = await readFile("resources/default-images/key_active.png");
  const legacy = structuredClone(layout);
  assert.ok(legacy.keys[0].type === "key");
  legacy.keys[0].images.keyDefault = "";
  const manifest = {
    app: "KeMoSika", schemaVersion: 1, layout: { itemCount: 1 },
    files: { layout: "layout.json", images: [{ id: "pressed", fileName: "pressed.png", path: "images/pressed.png" }] }
  };
  const bytes = zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest)),
    "layout.json": strToU8(JSON.stringify(legacy)),
    "images/pressed.png": png
  });
  const source = readLayoutImportPackageFromArchive(bytes, "legacy.zip");
  assert.ok(source.layout.keys[0].type === "key");
  assert.equal(source.layout.keys[0].appearance?.type, "image");
  assert.deepEqual(source.layout.keys[0].images, legacy.keys[0].images);
  assert.equal(source.images.length, 1);
});

test("PNG-only exports keep version 1 for older app versions", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "kemosika-png-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const legacy = structuredClone(layout);
  assert.ok(legacy.keys[0].type === "key");
  legacy.keys[0].images.keyActive = "normal";
  await copyFile("resources/default-images/key_default.png", path.join(root, "normal.png"));
  const outputPath = path.join(root, "legacy.zip");
  await writeLayoutExportArchive({ layout: legacy, imageDirectory: root, images: [], outputPath });
  const entries = unzipSync(await readFile(outputPath));
  assert.equal(JSON.parse(strFromU8(entries["manifest.json"])).schemaVersion, 1);
  assert.equal(readLayoutImportPackageFromArchive(await readFile(outputPath), "legacy.zip").images.length, 1);
});

test("image-free standard keys round-trip without bundling image resources", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "kemosika-default-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const legacy = structuredClone(layout);
  assert.ok(legacy.keys[0].type === "key");
  legacy.keys[0].images = { keyDefault: "", keyActive: "", keyLocked: "" };
  const outputPath = path.join(root, "default.zip");
  await writeLayoutExportArchive({ layout: legacy, imageDirectory: root, images: [], outputPath });
  const source = readLayoutImportPackageFromArchive(await readFile(outputPath), "default.zip");
  assert.ok(source.layout.keys[0].type === "key");
  assert.deepEqual(source.layout.keys[0].images, legacy.keys[0].images);
  assert.equal(source.layout.keys[0].appearance?.type, "standard");
  assert.equal(source.images.length, 0);
  const archive = unzipSync(await readFile(outputPath));
  assert.equal(JSON.parse(strFromU8(archive["manifest.json"])).schemaVersion, 3);
});

test("nine-slice settings survive SVG/PNG archive export, import and ID remapping", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "kemosika-sliced-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await copyFile("resources/default-images/key_default.png", path.join(root, "normal.png"));
  await writeFile(path.join(root, "pressed.svg"), svg);
  const sliced = structuredClone(layout);
  assert.ok(sliced.keys[0].type === "key");
  sliced.keys[0].appearance = {
    type: "image", nineSlice: {
      keyDefault: { top: 9, right: 10, bottom: 11, left: 12 },
      keyActive: { top: 4, right: 5, bottom: 6, left: 7 }
    }
  };
  const outputPath = path.join(root, "sliced.kemosika-layout");
  await writeLayoutExportArchive({ layout: sliced, imageDirectory: root, outputPath, images: [
    { id: "normal", fileName: "normal.png" }, { id: "pressed", fileName: "pressed.svg" }
  ] });
  const bytes = await readFile(outputPath);
  assert.equal(JSON.parse(strFromU8(unzipSync(bytes)["manifest.json"])).schemaVersion, 3);
  const source = readLayoutImportPackageFromArchive(bytes, "sliced.kemosika-layout");
  let id = 0;
  const prepared = prepareLayoutImport({ sourcePackage: source, existingLayouts: [], createId: () => `new-${++id}` });
  assert.ok(prepared.layout.keys[0].type === "key");
  assert.deepEqual(prepared.layout.keys[0].appearance, sliced.keys[0].appearance);
  assert.equal(prepared.layout.keys[0].images.keyDefault, "new-1");
  assert.deepEqual(prepared.images.find((image) => image.id === "new-2")?.data, svg);
});

test("legacy built-in IDs keep the standard mode after archive IDs are remapped", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "kemosika-standard-archive-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await copyFile("resources/default-images/key_default.png", path.join(root, "key_default.png"));
  const standard = structuredClone(layout);
  assert.ok(standard.keys[0].type === "key");
  standard.keys[0].images = { keyDefault: "key_default", keyActive: "", keyLocked: "" };
  const outputPath = path.join(root, "standard.zip");
  await writeLayoutExportArchive({ layout: standard, imageDirectory: root, outputPath, images: [] });
  const source = readLayoutImportPackageFromArchive(await readFile(outputPath), "standard.zip");
  const prepared = prepareLayoutImport({ sourcePackage: source, existingLayouts: [], createId: () => "remapped" });
  assert.ok(prepared.layout.keys[0].type === "key");
  assert.equal(prepared.layout.keys[0].appearance?.type, "standard");
  assert.equal(prepared.layout.keys[0].images.keyDefault, "remapped");
});

test("recognizes SVG declarations and comments, rejects mislabeled or unrelated data", () => {
  assert.ok(isSvgImageData(strToU8(`<?xml version="1.0"?>\n<!-- exported -->\n${strFromU8(svg)}`)));
  assert.ok(isSvgImageData(strToU8('<svg xmlns="http://www.w3.org/2000/svg"/>')));
  assert.equal(isSvgImageData(strToU8("<svg>unfinished")), false);
  assert.equal(isSvgImageData(new Uint8Array([0xff, 0xff])), false);
  assert.throws(() => assertStoredImageData(svg, "wrong.png"), /有効な PNG または SVG/);
});

test("N11/D02: only decorations require v4, including shared assets in a directory, zip and layout archive", async t => {
  const root = await mkdtemp(path.join(tmpdir(), "kemosika-decorated-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const layout = decoratedLayout();
  const images = [{ id: "private-image", fileName: "shared.svg" }];
  const outputPath = path.join(root, "original.kemosika-layout");
  const input = { layout, images, imageDirectory: root, outputPath };
  await assert.rejects(writeLayoutExportArchive(input), /画像が見つかりません/);
  await writeFile(path.join(root, "shared.svg"), svg);
  await writeLayoutExportArchive(input);
  const bytes = await readFile(outputPath);
  const entries = unzipSync(bytes);
  const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
  assert.equal(manifest.schemaVersion, 4);
  assert.equal(manifest.files.images.length, 1);
  const source = await readLayoutImportPackageFromPath(outputPath);
  assert.deepEqual(source.layout, layout);
  assert.deepEqual(readLayoutImportPackageFromArchive(bytes, "other.zip"), source);
  await mkdir(path.join(root, "images"));
  for (const [file, data] of Object.entries(entries)) await writeFile(path.join(root, file), data);
  const directory = await readLayoutImportPackageFromPath(root);
  assert.deepEqual(directory, { ...source, sourceType: "directory" });
  let id = 0;
  const copy = prepareLayoutImport({ sourcePackage: directory, existingLayouts: [layout], createId: () => "copy-" + ++id });
  assert.deepEqual(copy.images, [{ id: "copy-1", data: svg }]);
  assert.deepEqual(copy.layout.keys, layout.keys.map(item =>
    item.type === "decoration" ? { ...item, image: "copy-1" } : item));
  assert.notEqual(layout.id, copy.layout.id);
  assert.equal(copy.layout.name, layout.name + " (import)");
  for (const schemaVersion of [1, 2, 3, 5, "4"]) {
    const corrupt = zipSync({ ...entries, "manifest.json": strToU8(JSON.stringify({ ...manifest, schemaVersion })) });
    assert.throws(() => readLayoutImportPackageFromArchive(corrupt, "other.zip"), /形式/);
  }
  const absent = zipSync({ ...entries, "manifest.json": strToU8(JSON.stringify({
    ...manifest, files: { ...manifest.files, images: [] }
  })) });
  assert.throws(() => readLayoutImportPackageFromArchive(absent, "other.zip"), /参照画像/);
  const plain = { ...layout, keys: layout.keys.filter(item => item.type !== "decoration") };
  const wrong = zipSync({ ...entries, "layout.json": strToU8(JSON.stringify(plain)) });
  assert.throws(() => readLayoutImportPackageFromArchive(wrong, "wrong.zip"), /形式/);
  const old = path.join(root, "compatible.kemosika-layout");
  await writeLayoutExportArchive({ ...input, layout: plain, outputPath: old });
  assert.equal(JSON.parse(strFromU8(unzipSync(await readFile(old))["manifest.json"])).schemaVersion, 3);
  assert.deepEqual(await readFile(outputPath), bytes);
});
