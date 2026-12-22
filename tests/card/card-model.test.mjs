import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  cardView,
  issueLabel,
  normalizeCardConfig,
  safeWarningUrl,
  DETAIL_OPTIONS,
  timingVisibility,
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
  assert.throws(() => normalizeCardConfig({ mode: "unsupported" }));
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

test("detailed mode defaults all content controls to visible", () => {
  const config = normalizeCardConfig({ mode: "detailed" });
  assert.equal(config.mode, "detailed");
  for (const [key] of DETAIL_OPTIONS) {
    assert.equal(config[key], true);
    assert.equal(normalizeCardConfig({ ...config, [key]: false })[key], false);
    assert.throws(() => normalizeCardConfig({ [key]: "false" }));
  }
});

test("detailed fields are mapped independently of summary fallback", () => {
  const sensor = fixture("flood-warning");
  const source = sensor.attributes.warnings[0];
  const view = cardView(sensor).warnings[0];
  assert.equal(view.bulletinSummary, source.summary);
  assert.equal(view.weatherSituation, source.weather_situation);
  assert.equal(view.details, source.details);
  assert.equal(view.safetyAdvice, source.safety_advice);
  assert.equal(view.expiryTime, source.expiry_time);
  assert.equal(view.nextIssue, source.next_issue);
  assert.equal(view.validityPeriod, source.validity_period);
  assert.equal(view.warningNumber, source.warning_number);
  assert.equal(view.warningUrl, source.warning_url);
  assert.deepEqual(view.referenceLinks, source.reference_links);
  delete source.summary;
  const fallback = cardView(sensor).warnings[0];
  assert.equal(fallback.bulletinSummary, "");
  assert.equal(fallback.summary, source.weather_situation);
});

test("malformed optional detail does not invalidate active warnings", () => {
  const sensor = fixture("single-warning");
  Object.assign(sensor.attributes.warnings[0], {
    summary: [],
    weather_situation: 1,
    details: null,
    safety_advice: {},
    expiry_time: false,
    next_issue: [],
    validity_period: "  ",
    warning_number: "7",
    warning_url: "javascript:alert(1)",
    reference_links: {},
  });
  const view = cardView(sensor);
  assert.equal(view.status, "active");
  const warning = view.warnings[0];
  for (const key of [
    "bulletinSummary",
    "weatherSituation",
    "details",
    "safetyAdvice",
    "expiryTime",
    "nextIssue",
    "validityPeriod",
    "warningUrl",
  ]) {
    assert.equal(warning[key], "", key);
  }
  assert.equal(warning.warningNumber, undefined);
  assert.deepEqual(warning.referenceLinks, []);
});

test("only absolute credential-free HTTPS bulletin links are retained", () => {
  assert.equal(
    safeWarningUrl(" https://example.invalid/warning "),
    "https://example.invalid/warning",
  );
  for (const url of [
    null,
    2,
    "javascript:alert(1)",
    "data:text/html,test",
    "//example.invalid",
    "/local/warning",
    "http://example.invalid",
    "https://user:password@example.invalid/",
    "https://example.invalid/a b",
    "https:///example.invalid",
    "https://",
    "https://example.invalid\\a",
  ]) {
    assert.equal(safeWarningUrl(url), "", String(url));
  }
  const sensor = fixture("flood-warning");
  const source = sensor.attributes.warnings[0];
  source.reference_links.push(
    null,
    [],
    { title: "bad", url: "javascript:alert(1)" },
    { url: "https://example.invalid/no-title" },
    source.reference_links[0],
    { title: "Second", url: "https://example.invalid/second" },
  );
  assert.deepEqual(cardView(sensor).warnings[0].referenceLinks, [
    source.reference_links[0],
    { title: "Second", url: "https://example.invalid/second" },
  ]);
});

test("date controls preserve existing mode defaults and legacy timing settings", () => {
  const timing = (config) => timingVisibility(normalizeCardConfig(config));
  assert.deepEqual(timing({ mode: "summary" }), { show_issue_time: true, show_expiry_time: false });
  assert.deepEqual(timing({ mode: "detailed" }), { show_issue_time: true, show_expiry_time: true });
  assert.deepEqual(timing({ mode: "detailed", show_timestamps: false }), {
    show_issue_time: false,
    show_expiry_time: false,
  });
  assert.deepEqual(timing({ mode: "summary", show_timestamps: false }), {
    show_issue_time: true,
    show_expiry_time: false,
  });
  assert.equal(normalizeCardConfig({ show_timestamps: false }).show_validity, false);
  const config = normalizeCardConfig({ mode: "summary" });
  assert.deepEqual(timing({ ...config, mode: "detailed" }), {
    show_issue_time: true,
    show_expiry_time: true,
  });
});

test("explicit date and validity switches are independent in both modes", () => {
  for (const mode of ["summary", "detailed"]) {
    for (const issued of [true, false]) {
      for (const expiry of [true, false]) {
        const config = normalizeCardConfig({
          mode,
          show_timestamps: false,
          show_issue_time: issued,
          show_expiry_time: expiry,
          show_validity: true,
        });
        assert.deepEqual(timingVisibility(config), {
          show_issue_time: issued,
          show_expiry_time: expiry,
        });
        assert.equal(config.show_validity, true);
      }
    }
  }
});

test("new date and safety configuration accepts only booleans and preserves safety defaults", () => {
  const defaults = normalizeCardConfig({});
  assert.equal(defaults.show_safety_advice, true);
  assert.equal(defaults.collapse_safety_advice, false);
  assert.equal(normalizeCardConfig({ collapse_safety_advice: true }).collapse_safety_advice, true);
  for (const key of [
    "show_issue_time",
    "show_expiry_time",
    "show_validity",
    "show_timestamps",
    "collapse_safety_advice",
  ]) {
    assert.throws(() => normalizeCardConfig({ [key]: "false" }), /must be true or false/);
  }
});

test("current integration schema retains supplied icon, string links and mixed-area bulletins", () => {
  const source = fixture("integration-current-schema");
  const view = cardView(source);
  assert.equal(view.status, "active");
  assert.equal(view.warnings[0].icon, "mdi:weather-sunny-alert");
  assert.deepEqual(view.warnings[0].referenceLinks, [
    { title: "example.invalid", url: "https://example.invalid/heat-preparedness" },
    { title: "example.invalid", url: "https://example.invalid/more" },
  ]);
  assert.equal(view.warnings[0].images.length, 2);
  source.attributes.warnings[0].issue_type = "Cancel";
  assert.equal(
    cardView(source).status,
    "active",
    "mixed-area severity takes precedence over issue type",
  );
  source.attributes.warnings[0].icon = "<svg onload=alert(1)>";
  assert.equal(cardView(source).warnings[0].icon, "", "reject non-MDI source icon");
});
