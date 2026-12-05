import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  cardView,
  issueLabel,
  normalizeCardConfig,
  validNavigation,
  warningSensorOptions,
} from "../../.build/card-model.js";

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8"));

for (const name of ["no-warnings", "resolved-warning"]) {
  test(`${name}: clear state`, () =>
    assert.deepEqual(cardView(fixture(name)), {
      status: "clear",
      warnings: [],
    }));
}
for (const name of ["unknown", "unavailable", "malformed"]) {
  test(`${name}: unavailable, not all-clear`, () => {
    assert.equal(cardView(fixture(name)).status, "unavailable");
  });
}
test("missing entity is unavailable", () => assert.equal(cardView().status, "unavailable"));
test("multiple active warnings preserve source order", () => {
  const sensor = fixture("multiple-warnings");
  const view = cardView(sensor);
  assert.equal(view.status, "active");
  assert.deepEqual(
    view.warnings.map((warning) => warning.id),
    sensor.attributes.warnings.map((warning) => warning.id),
  );
});
test("a same-count revision updates presentation", () => {
  const original = cardView(fixture("single-warning")).warnings[0];
  const revised = cardView(fixture("revised-warning")).warnings[0];
  assert.equal(original.id, revised.id);
  assert.notEqual(original.issueTime, revised.issueTime);
});
test("base-only and partially enriched warnings remain active", () => {
  assert.equal(cardView(fixture("single-warning")).warnings[0].summary, "");
  assert.equal(cardView(fixture("enrichment-unavailable")).status, "active");
});
test("summary fallback handles absent or malformed optional fields", () => {
  const sensor = fixture("single-warning");
  const warning = sensor.attributes.warnings[0];
  warning.summary = "  ";
  warning.weather_situation = "Synthetic heat conditions";
  warning.details = "Synthetic details";
  assert.equal(cardView(sensor).warnings[0].summary, warning.weather_situation);
  warning.weather_situation = 42;
  assert.equal(cardView(sensor).warnings[0].summary, warning.details);
  warning.summary = "Synthetic summary";
  assert.equal(cardView(sensor).warnings[0].summary, warning.summary);
});
test("invalid warning identity or duplicate identity is unavailable", () => {
  const sensor = fixture("multiple-warnings");
  sensor.attributes.warnings[1].id = sensor.attributes.warnings[0].id;
  assert.equal(cardView(sensor).status, "unavailable");
  sensor.attributes.warnings[0].id = "";
  assert.equal(cardView(sensor).status, "unavailable");
});
test("short title fallback works; missing both titles is unavailable", () => {
  const sensor = fixture("single-warning");
  const warning = sensor.attributes.warnings[0];
  delete warning.title;
  assert.equal(cardView(sensor).warnings[0].title, warning.short_title);
  delete warning.short_title;
  assert.equal(cardView(sensor).status, "unavailable");
});
test("configuration defaults and unrelated dashboard options are preserved", () => {
  const config = normalizeCardConfig({
    entity: "sensor.example_warnings",
    grid_options: { columns: 6 },
  });
  assert.equal(config.type, "custom:bom-alerts-card");
  assert.equal(config.mode, "compact");
  assert.equal(config.title, "BOM Warnings");
  assert.equal(config.navigation_path, "");
  assert.deepEqual(config.grid_options, { columns: 6 });
  assert.throws(() => normalizeCardConfig({ entity: "light.test" }));
  assert.throws(() => normalizeCardConfig({ mode: "detailed" }));
});
test("only local dashboard paths and simple popup fragments are permitted", () => {
  for (const path of [
    "",
    "/dashboard-weather/warnings",
    "#warnings",
    "/dashboard-weather/warnings#popup",
  ]) {
    assert.ok(validNavigation(path), path);
  }
  for (const path of [
    "https://example.com",
    "//example.com",
    "javascript:alert(1)",
    "/../test",
    "/%2fexample.com",
    "/a?x=1",
    "/a\\b",
    "#",
  ]) {
    assert.equal(validNavigation(path), false, path);
    assert.throws(() => normalizeCardConfig({ navigation_path: path }));
  }
});
test("sensor options include harness and selected unavailable entity", () => {
  const states = {
    "sensor.bom_alerts_dev_warnings": fixture("no-warnings"),
    "sensor.upper_coomera_warnings_warnings": fixture("unavailable"),
    "sensor.unrelated_temperature": { state: "30", attributes: {} },
    "input_select.bom_alerts_dev_scenario": { state: "Clear warnings", attributes: {} },
  };
  assert.deepEqual(warningSensorOptions({ states }, "sensor.missing"), [
    "sensor.bom_alerts_dev_warnings",
    "sensor.missing",
    "sensor.upper_coomera_warnings_warnings",
  ]);
});
test("issue timestamp is formatted only when valid", () => {
  assert.ok(issueLabel("2026-01-01T00:00:00Z"));
  assert.equal(issueLabel("bad timestamp"), "");
  assert.equal(issueLabel(""), "");
});
