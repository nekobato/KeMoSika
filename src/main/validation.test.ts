import assert from "node:assert/strict";
import test from "node:test";
import { parseLayoutData } from "./validation.ts";

const legacyLayout = {
  id: "legacy-layout",
  name: "Legacy layout",
  width: 800,
  height: 400,
  keys: [
    {
      id: "legacy-key",
      type: "key",
      codeMap: ["A"],
      width: 48,
      height: 48,
      x: 0,
      y: 0,
      rotation: 0,
      images: {
        keyDefault: "",
        keyActive: "",
        keyLocked: "",
      },
    },
  ],
};

const legacyMouse = {
  id: "legacy-mouse",
  type: "mouse",
  width: 120,
  height: 160,
  x: 0,
  y: 0,
  rotation: 0,
  buttonOverlays: {
    left: { default: "", active: "" },
    right: { default: "", active: "" },
    middle: { default: "", active: "" },
  },
  ring: {
    size: 160,
    color: "#ffffff",
    images: { ring: "", pointer: "" },
  },
  images: {
    mouseDefault: "",
    mouseLeftClick: "",
    mouseRightClick: "",
    mouseMiddleClick: "",
    mouseScrollUp: "",
    mouseScrollDown: "",
  },
};

test("defaults legacy key activation mode to any", () => {
  const layout = parseLayoutData(legacyLayout);
  const key = layout.keys[0];

  assert.equal(key.type, "key");
  if (key.type === "key") {
    assert.equal(key.activationMode, "any");
  }
});

test("validates persisted standard and per-state nine-slice settings", () => {
  const appearance = { type: "image", nineSlice: { keyDefault: { top: 8, right: 12, bottom: 8, left: 12 } } };
  const parsed = parseLayoutData({ ...legacyLayout, keys: [{ ...legacyLayout.keys[0], appearance }] });
  assert.ok(parsed.keys[0].type === "key");
  assert.deepEqual(parsed.keys[0].appearance, appearance);
  for (const bad of [
    { type: "unknown" },
    { type: "image", nineSlice: [] },
    { type: "image", nineSlice: { keyLocked: { top: 1, right: 1, bottom: 1, left: 1 } } },
    ...[-1, NaN, Infinity, 0.5, 100_001, "8", undefined].map((top) => ({
      type: "image", nineSlice: { keyDefault: { top, right: 8, bottom: 8, left: 8 } }
    }))
  ]) {
    assert.throws(() => parseLayoutData({ ...legacyLayout, keys: [{ ...legacyLayout.keys[0], appearance: bad }] }), /appearance/);
  }
});

test("rejects unsupported key activation modes", () => {
  assert.throws(
    () =>
      parseLayoutData({
        ...legacyLayout,
        keys: [{ ...legacyLayout.keys[0], activationMode: "mixed" }],
      }),
    /activationMode must be any or all/,
  );
});

test("accepts legacy and current keyboard text formats", () => {
  const legacyText = {
    isVisible: true,
    character: "Caps Lock",
    size: 16,
    color: "#ffffff",
  };
  const currentText = {
    isVisible: true,
    normalCharacter: "Caps Lock",
    shift: {
      isEnabled: false,
      character: "Caps Lock",
      changeOnCapsLock: false,
    },
    x: 0,
    y: 0,
    size: 16,
    color: "#ffffff",
  };

  for (const text of [legacyText, currentText]) {
    assert.doesNotThrow(() =>
      parseLayoutData({
        ...legacyLayout,
        keys: [{ ...legacyLayout.keys[0], text }],
      }),
    );
  }
});

test("adds empty X1 and X2 overlays to legacy mouse layouts", () => {
  const layout = parseLayoutData({
    ...legacyLayout,
    keys: [legacyMouse],
  });
  const mouse = layout.keys[0];

  assert.equal(mouse.type, "mouse");
  if (mouse.type === "mouse") {
    assert.deepEqual(mouse.buttonOverlays.x1, { default: "", active: "" });
    assert.deepEqual(mouse.buttonOverlays.x2, { default: "", active: "" });
  }
});

test("defaults legacy mouse speed sensitivity to 50", () => {
  const layout = parseLayoutData({
    ...legacyLayout,
    keys: [legacyMouse],
  });
  const mouse = layout.keys[0];

  assert.equal(mouse.type, "mouse");
  if (mouse.type === "mouse") {
    assert.equal(mouse.ring.speedSensitivity, 50);
  }
});

test("rejects mouse speed sensitivity outside the supported range", () => {
  assert.throws(
    () =>
      parseLayoutData({
        ...legacyLayout,
        keys: [
          {
            ...legacyMouse,
            ring: { ...legacyMouse.ring, speedSensitivity: 101 },
          },
        ],
      }),
    /ring\.speedSensitivity is out of range/,
  );
});

test("rejects malformed X1 overlay data", () => {
  assert.throws(
    () =>
      parseLayoutData({
        ...legacyLayout,
        keys: [
          {
            ...legacyMouse,
            buttonOverlays: {
              ...legacyMouse.buttonOverlays,
              x1: "invalid",
            },
          },
        ],
      }),
    /buttonOverlays\.x1 must be an object/,
  );
});
