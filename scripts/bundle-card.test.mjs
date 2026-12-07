import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

test("single-file build registers the card and editor without a global loader", async () => {
  const elements = new Map();
  globalThis.HTMLElement = class {};
  globalThis.customElements = {
    get: (name) => elements.get(name),
    define: (name, value) => elements.set(name, value),
  };
  globalThis.window = { customCards: [] };
  try {
    const manifest = JSON.parse(readFileSync("hacs.json", "utf8"));
    assert.equal(manifest.filename, "bom-alerts-card.js");
    assert.equal(manifest.hide_default_branch, true);
    assert.equal(manifest.country, "AU");
    assert.deepEqual(readdirSync("dist"), [manifest.filename]);
    const source = readFileSync("dist/bom-alerts-card.js", "utf8");
    assert.doesNotMatch(source, /^\s*import\s/m);
    const { BomAlertsCard, BUILD_ID } = await import("../dist/bom-alerts-card.js");
    assert.match(BUILD_ID, /^[a-f0-9]{12}$/);
    assert.equal(elements.get("bom-alerts-card"), BomAlertsCard);
    assert.ok(elements.has("bom-alerts-card-editor"));
    assert.equal(globalThis.window.customCards[0].type, "bom-alerts-card");
    assert.equal(globalThis.define, undefined);
  } finally {
    delete globalThis.HTMLElement;
    delete globalThis.customElements;
    delete globalThis.window;
  }
});
