/** H02、N01、N09。倍率、パンと編集用の白・黒は出力データから独立する。 */
import test from "node:test";
import assert from "node:assert/strict";
import { fitCanvas, layoutPoint, validDimension, viewScroll, workBackground } from "./viewport.ts";

test("H02: edited dimensions are integral and bounded, old sizes survive unrelated changes", () => {
  for (const input of ["", "39", "4097", "39.7", "NaN", "1e3"]) assert.equal(validDimension(input, 800), false);
  for (const input of ["40", "4096"]) assert.ok(validDimension(input, 800));
  assert.ok(validDimension("18", 18));
});

test("N01: empty and 104-key layouts fit with the drawer and reserved controls", () => {
  for (const view of [{ width: 624, height: 372 }, { width: 960, height: 572 }, { width: 1200, height: 532 }]) {
    for (const layout of [{ width: 800, height: 400 }, { width: 1440, height: 420 }, { width: 4096, height: 4096 }]) {
      const zoom = fitCanvas(view, layout);
      assert.ok(layout.width * zoom <= view.width - 60 && layout.height * zoom <= view.height - 128);
    }
  }
  assert.equal(fitCanvas({ width: 960, height: 572 }, { width: 1440, height: 420 }), 0.625);
});

test("N01: pan, zoom, first drag and drop use the same coordinates", () => {
  const view = { width: 960, height: 420 };
  const center = { x: 142, y: 203 };
  for (const zoom of [0.5, 0.625, 1, 2]) {
    const scroll = viewScroll(center, view, zoom, 2400);
    const origin = { x: 2400 - scroll.x, y: 2400 - scroll.y };
    assert.deepEqual(layoutPoint({ x: 480, y: 210 }, origin, zoom), center);
    assert.deepEqual(layoutPoint({ x: 480 + zoom * 40, y: 210 - zoom * 32 }, origin, zoom), { x: 182, y: 171 });
  }
});

test("B01/N09: white and black do not touch the output color or image", () => {
  const original = Object.freeze({ color: "#F160CF", image: "sky" });
  for (const surface of ["white", "black"] as const) {
    assert.equal(workBackground(original, surface)["--layout-background-image"], "none");
  }
  const output = workBackground(original, "output");
  assert.equal(output["--layout-background-color"], "#F160CF");
  assert.match(output["--layout-background-image"], /sky/);
});
