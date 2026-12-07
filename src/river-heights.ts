import type { RiverHeight } from "./types.js";

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Keep valid observations in source order, without inferring units or missing values. */
export function riverHeights(value: unknown): RiverHeight[] {
  if (!Array.isArray(value)) return [];
  const observations: RiverHeight[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const location = text(row.location);
    const unit = text(row.unit);
    if (!location || !unit || typeof row.height !== "number" || !Number.isFinite(row.height)) {
      continue;
    }
    const tendency = text(row.tendency);
    const observationTime = text(row.observation_time);
    observations.push({
      location,
      height: row.height,
      unit,
      ...(tendency ? { tendency } : {}),
      ...(observationTime ? { observation_time: observationTime } : {}),
    });
  }
  return observations;
}

/** Display recognised trends with text as well as a directional indicator. */
export function tendencyLabel(value?: string): string {
  switch (value?.toLowerCase()) {
    case "rising":
      return "↑ Rising";
    case "falling":
      return "↓ Falling";
    case "steady":
      return "→ Steady";
    default:
      return value ?? "";
  }
}
