import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  resolveMediaImageFileName,
  resolveStoredImageFileName,
  resolveStoredImagePath
} from "./image-files.ts";

test("resolves registered SVGs, bundled PNGs and extensionless SVG IDs", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "kemosika-images-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(path.join(root, "old.png"), "png");
  writeFileSync(path.join(root, "new.svg"), "svg");

  assert.equal(resolveStoredImageFileName(root, "old"), "old.png");
  assert.equal(resolveStoredImageFileName(root, "new"), "new.svg");
  assert.equal(resolveMediaImageFileName("media://images/alias", root, [
    { id: "alias", fileName: "new.svg" }
  ]), "new.svg");
  assert.equal(resolveMediaImageFileName("media://images/old.png", root), "old.png");
  assert.equal(resolveMediaImageFileName("media://images/new.svg", root), "new.svg");
});

test("rejects traversal, unsupported formats, external hosts and unsafe metadata", () => {
  for (const name of ["../image.svg", "folder/image.png", "image.html", "image.svg.png/../secret"]) {
    assert.throws(() => resolveStoredImagePath("/tmp/images", name));
  }
  for (const url of [
    "media://images/%2e%2e%2fsecret.svg",
    "media://images/%5csecret.svg",
    "media://other/image.svg",
    "file:///etc/passwd",
    "media://images/image.html"
  ]) {
    assert.equal(resolveMediaImageFileName(url, "/tmp/images"), null);
  }
  assert.equal(resolveMediaImageFileName("media://images/alias", "/tmp/images", [
    { id: "alias", fileName: "../secret.svg" }
  ]), null);
});
