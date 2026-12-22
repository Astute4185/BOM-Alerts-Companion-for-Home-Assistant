import assert from "node:assert/strict";
import { test } from "node:test";
import {
  APPEARANCE_OPTIONS,
  cardHidden,
  cardView,
  normalizeCardConfig,
  statusIcon,
  warningIcon,
} from "../../.build/card-model.js";

const state = (state, warnings) => ({
  entity_id: "sensor.dev_warnings",
  state,
  attributes: { warnings },
});
const warning = (type, id = type) => ({
  id,
  type,
  title: "Synthetic warning",
  warning_group_type: "major",
});

test("appearance defaults preserve existing mode, visibility and navigation", () => {
  const config = normalizeCardConfig({ navigation_path: "#warnings" });
  assert.equal(config.mode, "compact");
  assert.equal(config.tap_action, "none");
  assert.equal(config.navigation_path, "#warnings");
  assert.equal(config.show_warning_count, true);
  assert.equal(config.show_warning_icons, true);
  assert.equal(config.hide_when_clear, false);
  assert.equal(config.active_icon, "");
  assert.equal(config.accent_color, "");
  for (const [key] of APPEARANCE_OPTIONS) {
    assert.throws(() => normalizeCardConfig({ [key]: "false" }));
  }
});

test("badge and header actions are valid; unsupported actions are rejected", () => {
  for (const tap_action of ["none", "navigate", "more-info"]) {
    assert.equal(normalizeCardConfig({ mode: "badge", tap_action }).tap_action, tap_action);
  }
  assert.throws(() => normalizeCardConfig({ tap_action: "call-service" }));
  assert.throws(() =>
    normalizeCardConfig({ tap_action: "navigate", navigation_path: "//example.invalid" }),
  );
});

test("custom appearance accepts only MDI icons and six-digit hex colours", () => {
  const config = normalizeCardConfig({ active_icon: "mdi:bell", accent_color: "#12aBcD" });
  assert.equal(config.active_icon, "mdi:bell");
  assert.equal(config.accent_color, "#12aBcD");
  for (const active_icon of ["http://example.invalid", "mdi:bad icon", "<svg>"]) {
    assert.throws(() => normalizeCardConfig({ active_icon }));
  }
  for (const accent_color of [
    "red",
    "#fff",
    "url(https://example.invalid)",
    "#123456; color:red",
  ]) {
    assert.throws(() => normalizeCardConfig({ accent_color }));
  }
});

test("hide when clear requires a valid snapshot and never hides unavailable or preview", () => {
  const config = normalizeCardConfig({ hide_when_clear: true });
  const clear = cardView(state("0", []));
  assert.equal(cardHidden(clear, config, false), true);
  assert.equal(cardHidden(clear, config, true), false);
  assert.equal(cardHidden(clear, normalizeCardConfig({}), false), false);
  for (const input of [
    undefined,
    state("unavailable", []),
    state("0", null),
    state("0", [warning("flood_watch")]),
    state("1", [warning("flood_watch")]),
  ]) {
    assert.equal(cardHidden(cardView(input), config, false), false);
  }
});

test("icons reflect source type without inferring severity", () => {
  const icons = {
    flood_watch: "mdi:home-flood",
    flood_warning: "mdi:home-flood",
    heatwave_warning: "mdi:thermometer-high",
    severe_thunderstorm_warning: "mdi:weather-lightning",
    tropical_cyclone_watch: "mdi:weather-hurricane",
    tropical_cyclone_warning: "mdi:weather-hurricane",
    fire_weather_warning: "mdi:fire",
    unknown: "mdi:alert-outline",
    "": "mdi:alert-outline",
  };
  for (const [type, icon] of Object.entries(icons)) assert.equal(warningIcon(type), icon);
  const config = normalizeCardConfig({});
  const flood = cardView(state("1", [warning("flood_watch")]));
  assert.equal(statusIcon(flood, config), icons.flood_watch);
  const mixed = cardView(state("2", [warning("flood_watch"), warning("heatwave_warning")]));
  assert.equal(statusIcon(mixed, config), "mdi:alert-outline");
  assert.equal(
    statusIcon(flood, normalizeCardConfig({ show_warning_icons: false })),
    "mdi:alert-outline",
  );
  const custom = normalizeCardConfig({ active_icon: "mdi:bell" });
  assert.equal(statusIcon(flood, custom), "mdi:bell");
  assert.equal(statusIcon(cardView(state("0", [])), custom), "mdi:check-circle-outline");
  assert.equal(statusIcon(cardView(), custom), "mdi:alert-circle-outline");
});

test("explicit cancellations are excluded from the active view and hide the card", () => {
  const config = normalizeCardConfig({ hide_when_clear: true });
  const cancelled = [
    { issue_type: "Alert", phase: "cancelled", severity_code: ["CAN"] },
    { issue_type: "Cancel" },
    { phase: "cancelled" },
    { issue_type: "Alert", severity_code: ["CAN"] },
    { issue_type: " alert ", phase: " CANCELLED ", severity_code: [" can "] },
  ];
  for (const fields of cancelled) {
    const item = { ...warning("heatwave_warning", "cancelled"), ...fields };
    const view = cardView(state("1", [item]));
    assert.deepEqual(view, { status: "clear", warnings: [] });
    assert.equal(cardHidden(view, config, false), true);
    assert.equal(cardHidden(view, config, true), false);
    assert.equal(cardHidden(view, normalizeCardConfig({}), false), false);
    const mixed = cardView(state("2", [item, warning("flood_warning")]));
    assert.equal(mixed.status, "active");
    assert.deepEqual(
      mixed.warnings.map((entry) => entry.id),
      ["flood_warning"],
    );
    assert.equal(cardHidden(mixed, config, false), false);
  }
});

test("partial cancellations and final warnings remain visible", () => {
  const config = normalizeCardConfig({ hide_when_clear: true });
  for (const fields of [
    { issue_type: "Alert", phase: "cancelled", severity_code: ["CAN", "SEV"] },
    { issue_type: "Update", severity_code: ["STR", "CAN", "GALE"] },
    { issue_type: "Update", phase: "final", severity_code: ["BLWMIN"] },
    { severity_code: ["CAN", null] },
  ]) {
    const view = cardView(state("1", [{ ...warning("flood_warning"), ...fields }]));
    assert.equal(view.status, "active");
    assert.equal(view.warnings.length, 1);
    assert.equal(cardHidden(view, config, false), false);
  }
});

test("cancellations do not bypass source count or identity validation", () => {
  const config = normalizeCardConfig({ hide_when_clear: true });
  const item = { ...warning("heatwave_warning"), phase: "cancelled" };
  for (const input of [
    state("unavailable", [item]),
    state("0", [item]),
    state("2", [item, item]),
    state("1", [{ ...item, id: "" }]),
    state("1", [{ ...item, title: "" }]),
  ]) {
    const view = cardView(input);
    assert.equal(view.status, "unavailable");
    assert.equal(cardHidden(view, config, false), false);
  }
});

test("integration icon overrides the fallback without accepting unsafe icon values", () => {
  const config = normalizeCardConfig({});
  const record = warning("marine_wind_warning");
  record.icon = "mdi:weather-windy";
  let view = cardView(state("1", [record]));
  assert.equal(statusIcon(view, config), "mdi:weather-windy");
  record.icon = "not-an-icon";
  view = cardView(state("1", [record]));
  assert.equal(statusIcon(view, config), "mdi:alert-outline");
});
