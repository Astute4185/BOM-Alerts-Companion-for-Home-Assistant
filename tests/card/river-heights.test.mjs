import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cardView, normalizeCardConfig } from "../../.build/card-model.js";
import { riverHeights, tendencyLabel } from "../../.build/river-heights.js";

const fixture = () =>
  JSON.parse(readFileSync(new URL("../fixtures/flood-warning.json", import.meta.url), "utf8"));

test("canonical observations preserve order, signed heights and original times", () => {
  const source = fixture().attributes.warnings[0].river_heights;
  assert.deepEqual(riverHeights(source), source);
  assert.deepEqual(cardView(fixture()).warnings[0].riverHeights, source);
  const rows = [
    { location: "B", height: 0, unit: "m", observation_time: "7:15 am Tuesday" },
    { location: "A", height: -0.12345, unit: "cm", tendency: "falling" },
    { location: "A", height: 1, unit: "m", tendency: "steady" },
  ];
  assert.deepEqual(riverHeights(rows), rows);
});

test("missing or malformed collections do not produce observations", () => {
  for (const value of [undefined, null, [], {}, "invalid", 0]) {
    assert.deepEqual(riverHeights(value), []);
  }
});

test("invalid rows are skipped without discarding valid siblings", () => {
  const valid = { location: "Gauge", height: 0, unit: "m" };
  const invalid = [
    null,
    [],
    "row",
    {},
    { ...valid, location: " " },
    { ...valid, height: "0" },
    { ...valid, height: NaN },
    { ...valid, height: Infinity },
    { ...valid, unit: null },
    { ...valid, unit: " " },
  ];
  assert.deepEqual(riverHeights([...invalid, valid, ...invalid]), [valid]);
  const sensor = fixture();
  sensor.attributes.warnings[0].river_heights = invalid;
  assert.equal(cardView(sensor).status, "active");
  assert.deepEqual(cardView(sensor).warnings[0].riverHeights, []);
});

test("optional fields are omitted if invalid and whitespace is trimmed", () => {
  const valid = { location: " Gauge ", height: 2.25, unit: " m " };
  assert.deepEqual(riverHeights([{ ...valid, tendency: {}, observation_time: 123 }]), [
    { location: "Gauge", height: 2.25, unit: "m" },
  ]);
  assert.deepEqual(
    riverHeights([{ ...valid, tendency: " rising ", observation_time: " 7:15 am " }]),
    [
      {
        location: "Gauge",
        height: 2.25,
        unit: "m",
        tendency: "rising",
        observation_time: "7:15 am",
      },
    ],
  );
});

test("trend labels use arrows and words without inventing unknown trends", () => {
  assert.equal(tendencyLabel("rising"), "↑ Rising");
  assert.equal(tendencyLabel("FALLING"), "↓ Falling");
  assert.equal(tendencyLabel("steady"), "→ Steady");
  assert.equal(tendencyLabel("variable"), "variable");
  assert.equal(tendencyLabel(), "");
});

test("river-height visibility defaults on and accepts only boolean configuration", () => {
  assert.equal(normalizeCardConfig({}).show_river_heights, true);
  assert.equal(normalizeCardConfig({ show_river_heights: false }).show_river_heights, false);
  assert.throws(() => normalizeCardConfig({ show_river_heights: "false" }));
});

test("same-warning observation changes map without issue time or count changes", () => {
  const sensor = fixture();
  const before = cardView(sensor);
  sensor.attributes.warnings[0].river_heights[0].height = 5.15;
  const after = cardView(sensor);
  assert.equal(after.warnings[0].id, before.warnings[0].id);
  assert.equal(after.warnings[0].issueTime, before.warnings[0].issueTime);
  assert.equal(after.warnings[0].riverHeights[0].height, 5.15);
  assert.equal(before.warnings[0].riverHeights[0].height, 4.85);
});
