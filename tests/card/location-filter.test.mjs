import assert from "node:assert/strict";
import { test } from "node:test";
import { cardView, normalizeCardConfig } from "../../.build/card-model.js";
import {
  normalizeLocations,
  normalizedWords,
  warningMatchesLocations,
} from "../../.build/location-filter.js";

const warning = (id, fields = {}) => ({
  id,
  title: `TEST — Warning ${id}`,
  type: "severe_thunderstorm_warning",
  ...fields,
});
const snapshot = (...warnings) => ({ state: String(warnings.length), attributes: { warnings } });
const config = (includes = [], excludes = []) =>
  normalizeCardConfig({ include_locations: includes, exclude_locations: excludes });

test("location lists default to empty, parse editor lines and reject malformed configuration", () => {
  assert.deepEqual(config().include_locations, []);
  assert.deepEqual(config().exclude_locations, []);
  assert.deepEqual(config(" Noosa Heads\nMaroochydore\nnoosa   heads\n\n").include_locations, [
    "Noosa Heads",
    "Maroochydore",
  ]);
  assert.deepEqual(normalizeLocations([" Gympie ", "GYMPIE"]), ["Gympie"]);
  for (const value of [123, {}, [123], ["OK", null], Array(51).fill("Town"), ["x".repeat(81)]]) {
    assert.throws(() => normalizeCardConfig({ include_locations: value }), String(value));
    assert.throws(() => normalizeCardConfig({ exclude_locations: value }), String(value));
  }
});

test("named locations use case-insensitive complete-word/phrase matching", () => {
  const item = warning("TEST_1", {
    area_summary: ["Parts of the Wide Bay and Burnett districts"],
    summary: "Locations which may be affected include Maroochydore, Noosa Heads and Cooroy.",
  });
  for (const place of ["noosa heads", "NOOSA  HEADS", "Maroochydore", "Cooroy", "wide bay"]) {
    assert.equal(warningMatchesLocations(item, [place], []), true, place);
  }
  for (const place of ["Roma", "Noos", "noosa headland", "Bundaberg", "Sunshine Coast"]) {
    assert.equal(warningMatchesLocations(item, [place], []), false, place);
  }
  assert.equal(normalizedWords("St. George — Noosa-Heads"), "st george noosa heads");
});

test("exclusion overrides inclusion and can suppress any bulletin containing an excluded town", () => {
  const warningBoth = warning("TEST_1", { summary: "Noosa Heads, Gympie and Maroochydore" });
  assert.equal(warningMatchesLocations(warningBoth, ["Noosa Heads"], ["Gympie"]), false);
  assert.equal(warningMatchesLocations(warningBoth, [], ["Gympie"]), false);
  assert.equal(warningMatchesLocations(warningBoth, ["Noosa Heads", "Caloundra"], []), true);
  assert.equal(warningMatchesLocations(warningBoth, [], []), true);
});

test("only geographic candidate fields are searched; nulls and malformed optional data are ignored", () => {
  const item = warning("TEST_1", {
    title: "Test — flood warning",
    sub_title: "parts of Noosa Heads",
    river_heights: [{ location: "Gympie", height: 2.5 }, null, { location: 10 }],
    weather_situation: "Caloundra mentioned as context",
    safety_advice: "Maroochydore is a safety contact point",
    area_summary: [null, false, "Gympie region"],
  });
  for (const match of ["Noosa Heads", "Gympie"])
    assert.equal(warningMatchesLocations(item, [match], []), true);
  for (const miss of ["Caloundra", "Maroochydore"])
    assert.equal(warningMatchesLocations(item, [miss], []), false);
  assert.equal(warningMatchesLocations(warning("TEST_2"), ["Noosa"], []), false);
  assert.equal(
    warningMatchesLocations(
      warning("TEST_3", { summary: "Noosa", details: "Heads" }),
      ["Noosa Heads"],
      [],
    ),
    false,
  );
});

test("filtered card counts preserve sensor validity and treat unmatched scope separately from unavailable", () => {
  const coastal = warning("TEST_COAST", { area_summary: ["Noosa Heads"] });
  const inland = warning("TEST_INLAND", { summary: "Gympie is affected" });
  const generic = warning("TEST_GENERIC", { title: "TEST — Broad region" });
  const sensor = snapshot(coastal, inland, generic);
  assert.deepEqual(
    cardView(sensor, config(["Noosa Heads"])).warnings.map((w) => w.id),
    ["TEST_COAST"],
  );
  assert.deepEqual(
    cardView(sensor, config([], ["Gympie"])).warnings.map((w) => w.id),
    ["TEST_COAST", "TEST_GENERIC"],
  );
  assert.equal(cardView(sensor, config(["Bundaberg"])).status, "clear");
  assert.equal(cardView(sensor, config()).warnings.length, 3);
  assert.equal(cardView({ ...sensor, state: "2" }, config(["Noosa Heads"])).status, "unavailable");
  assert.equal(
    cardView(snapshot({ ...coastal, id: "" }, inland, generic), config(["Gympie"])).status,
    "unavailable",
  );
  const cancelled = warning("CANCEL", { phase: "cancelled", area_summary: ["Noosa Heads"] });
  assert.equal(cardView(snapshot(cancelled, coastal), config(["Noosa Heads"])).warnings.length, 1);
});
