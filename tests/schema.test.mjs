import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyWarningState, warningRevision } from "../.build/warning-state.js";

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const warnings = (name) => fixture(name).attributes.warnings;
const status = (name) => {
  const { state, attributes } = fixture(name);
  return classifyWarningState(state, attributes.warnings);
};
const revision = (warning) => warningRevision(warning.id, warning.issue_time);

for (const name of ["no-warnings", "resolved-warning"]) {
  test(`${name}: valid all-clear`, () => assert.equal(status(name), "clear"));
}
for (const name of [
  "single-warning",
  "multiple-warnings",
  "revised-warning",
  "flood-warning",
  "heatwave-warning",
  "single-image",
  "image-gap",
  "first-image-failed",
  "no-image",
  "enrichment-unavailable",
  "integration-current-schema",
]) {
  test(`${name}: valid active list and planned field shapes`, () => {
    assert.equal(status(name), "active");
    for (const warning of warnings(name)) {
      for (const field of [
        "id",
        "type",
        "title",
        "short_title",
        "state",
        "warning_group_type",
        "issue_time",
        "expiry_time",
        "phase",
      ]) {
        assert.equal(typeof warning[field], "string", field);
        assert.ok(warning[field].length > 0, field);
      }
      for (const field of [
        "summary",
        "weather_situation",
        "details",
        "safety_advice",
        "next_issue",
        "validity_period",
        "warning_url",
        "enrichment_status",
      ]) {
        if (field in warning) assert.equal(typeof warning[field], "string", field);
      }
      if ("warning_number" in warning) assert.ok(Number.isInteger(warning.warning_number));
      for (const link of warning.reference_links ?? []) {
        if (typeof link === "string") assert.match(link, /^https:\/\//);
        else {
          assert.equal(typeof link.title, "string");
          assert.equal(typeof link.url, "string");
        }
      }
      assert.ok(!("image_url" in warning));
      assert.ok(!("image_urls" in warning));
      if ("images" in warning) {
        assert.ok(Array.isArray(warning.images) && warning.images.length > 0);
        let last = 0;
        for (const image of warning.images) {
          assert.ok(Number.isInteger(image.sequence) && image.sequence > last);
          last = image.sequence;
          assert.match(
            image.url,
            /^(?:\/media\/local\/|https:\/\/api\.bom\.gov\.au\/apikey\/v1\/products\/)/,
          );
          if ("local_url" in image) assert.match(image.local_url, /^\/media\/local\//);
          if ("cache_status" in image)
            assert.ok(["cached", "unavailable"].includes(image.cache_status));
          assert.match(image.content_type, /^image\//);
          for (const field of ["title", "alt_text", "caption"]) {
            if (field in image) assert.equal(typeof image[field], "string");
          }
        }
      }
      for (const row of warning.river_heights ?? []) {
        assert.equal(typeof row.location, "string");
        assert.ok(Number.isFinite(row.height));
        assert.equal(row.unit, "m");
        for (const field of ["tendency", "observation_time"]) {
          if (field in row) assert.equal(typeof row[field], "string");
        }
      }
    }
  });
}
for (const name of ["unavailable", "unknown", "malformed"]) {
  test(`${name}: never all-clear`, () => assert.equal(status(name), "unavailable"));
}
test("invalid and inconsistent states are not all-clear", () => {
  for (const [state, list] of [
    ["0", null],
    ["0", [{}]],
    ["1", []],
    ["1", [null]],
    ["1", ["invalid"]],
    ["", []],
    [0, []],
    ["-1", []],
    ["0.0", []],
  ]) {
    assert.equal(classifyWarningState(state, list), "unavailable");
  }
});
test("revision changes without a count change; enrichment alone does not change it", () => {
  const original = warnings("single-warning")[0];
  const updated = warnings("revised-warning")[0];
  assert.equal(original.id, updated.id);
  assert.notEqual(revision(original), revision(updated));
  assert.equal(revision(updated), revision(warnings("flood-warning")[0]));
  assert.equal(revision(original), revision(warnings("enrichment-unavailable")[0]));
  assert.equal(revision(original), revision(warnings("multiple-warnings")[0]));
  assert.notEqual(revision(original), revision(warnings("multiple-warnings")[1]));
  assert.equal(warningRevision(undefined, original.issue_time), undefined);
  assert.equal(warningRevision(original.id, " "), undefined);
});
test("images preserve sequence gaps and recover in source order", () => {
  const full = warnings("heatwave-warning")[0];
  const gap = warnings("image-gap")[0];
  const firstFailed = warnings("first-image-failed")[0];
  const single = warnings("single-image")[0];
  const noImage = warnings("no-image")[0];
  assert.deepEqual(
    full.images.map((image) => image.sequence),
    [1, 2, 3],
  );
  assert.deepEqual(
    gap.images.map((image) => image.sequence),
    [1, 3],
  );
  assert.deepEqual(
    firstFailed.images.map((image) => image.sequence),
    [2, 3],
  );
  assert.equal(firstFailed.images[0].url, full.images[1].url);
  assert.equal(single.images.length, 1);
  assert.ok(!("images" in noImage));
  assert.equal(revision(gap), revision(full));
});
test("river observations retain source order and optional fields", () => {
  const rows = warnings("flood-warning")[0].river_heights;
  assert.deepEqual(
    rows.map((row) => row.location),
    ["Example Gauge A", "Example Gauge B"],
  );
  assert.equal(rows[0].height, 4.85);
  assert.equal(rows[1].height, -0.15);
  assert.ok(!("tendency" in rows[1]));
  assert.ok(!("observation_time" in rows[1]));
});
