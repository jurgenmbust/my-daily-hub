import test from "node:test";
import assert from "node:assert/strict";
import {
  validPalettes,
  savedPalettes,
  savePalettes,
  paletteTokens,
  contrast,
} from "../src/palette.mjs";
import { applyTheme } from "../src/theme.mjs";
test("custom palettes reject invalid CSS and keep accounts independent", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage"),
    data = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => data.set(k, v),
    },
  });
  try {
    const p = {
      light: { accent: "#4455aa", background: "#ffffff", focus: "#aabbcc" },
    };
    savePalettes(p, "alice");
    assert.deepEqual(savedPalettes("alice"), p);
    assert.deepEqual(savedPalettes("bob"), {});
    assert.deepEqual(
      validPalettes({
        dark: {
          accent: "url(https://example.com)",
          background: "#000000",
          focus: "#ffffff",
        },
      }),
      {},
    );
    assert.deepEqual(
      paletteTokens({
        accent: "red;display:none",
        background: "#000000",
        focus: "#ffffff",
      }),
      {},
    );
    data.set("hub.palette.user.bob", "broken json");
    assert.deepEqual(savedPalettes("bob"), {});
    savePalettes({}, "alice");
    assert.deepEqual(savedPalettes("alice"), {});
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  }
});
test("generated text and button colors remain readable with light, dark and midtone backgrounds", () => {
  for (const background of [
    "#ffffff",
    "#000000",
    "#757575",
    "#808080",
    "#ff0000",
    "#0000ff",
    "#9ed1dd",
  ])
    for (const accent of ["#ffffff", "#000000", "#ffff00", "#4455aa"]) {
      const p = paletteTokens({ accent, background, focus: "#ffffff" });
      for (const bg of [p["--page"], p["--surface"]]) {
        assert.ok(contrast(p["--text"], bg) >= 4.5, background);
        assert.ok(contrast(p["--muted"], bg) >= 4.5, background);
        assert.ok(contrast(p["--primary"], bg) >= 4.5, background);
      }
      assert.ok(contrast(p["--primary"], p["--button-text"]) >= 4.5);
    }
});
test("system theme changes select their own palette and reset removes overrides", () => {
  const w = Object.getOwnPropertyDescriptor(globalThis, "window"),
    d = Object.getOwnPropertyDescriptor(globalThis, "document");
  const listeners = new Set(),
    tokens = new Map(),
    media = {
      matches: false,
      addEventListener: (_, fn) => listeners.add(fn),
      removeEventListener: (_, fn) => listeners.delete(fn),
    };
  const html = {
    dataset: {},
    style: {
      setProperty: (k, v) => tokens.set(k, v),
      removeProperty: (k) => tokens.delete(k),
    },
  };
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { matchMedia: () => media },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { documentElement: html, querySelector: () => null },
  });
  try {
    const stop = applyTheme("system", {
      light: { accent: "#4455aa", background: "#ffffff", focus: "#4455aa" },
      dark: { accent: "#aabbcc", background: "#000000", focus: "#aabbcc" },
    });
    assert.equal(tokens.get("--page"), "#ffffff");
    media.matches = true;
    listeners.forEach((fn) => fn());
    assert.equal(tokens.get("--page"), "#000000");
    stop();
    assert.equal(listeners.size, 0);
    applyTheme("light", {})();
    assert.equal(tokens.size, 0);
  } finally {
    if (w) Object.defineProperty(globalThis, "window", w);
    else delete globalThis.window;
    if (d) Object.defineProperty(globalThis, "document", d);
    else delete globalThis.document;
  }
});
