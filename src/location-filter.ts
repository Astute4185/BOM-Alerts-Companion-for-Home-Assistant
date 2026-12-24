/**
 * Best-effort named-place matching against text supplied in a warning.
 * This is not a geospatial containment test: an unmentioned place cannot match.
 * Keep the source fields and normalization in sync with the automation blueprint.
 */

export const LOCATION_FIELDS = ["title", "sub_title", "summary", "details"] as const;
const MAX_LOCATIONS = 50;
const MAX_LENGTH = 80;

export function normalizeLocations(value: unknown, name = "Locations"): string[] {
  const entries = typeof value === "string" ? value.split(/\r?\n/) : (value ?? []);
  if (!Array.isArray(entries) || entries.some((entry) => typeof entry !== "string")) {
    throw new Error(`${name} must be a list of place names (one per line).`);
  }
  if (entries.length > MAX_LOCATIONS) throw new Error(`${name} supports up to 50 place names.`);
  const unique = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of entries) {
    const place = raw.trim();
    if (!place) continue;
    if (place.length > MAX_LENGTH)
      throw new Error(`${name} place names must be 80 characters or less.`);
    const normalized = normalizedWords(place);
    if (!normalized || unique.has(normalized)) continue;
    unique.add(normalized);
    cleaned.push(place);
  }
  return cleaned;
}

/** Unicode letters and digits retained; punctuation and whitespace become boundaries. */
export function normalizedWords(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function sourceLocations(warning: Record<string, unknown>): string[] {
  const result: string[] = [];
  for (const field of LOCATION_FIELDS) {
    const value = warning[field];
    if (typeof value === "string") result.push(value);
  }
  const areas = warning.area_summary;
  if (typeof areas === "string") result.push(areas);
  else if (Array.isArray(areas)) {
    for (const area of areas) if (typeof area === "string") result.push(area);
  }
  if (Array.isArray(warning.river_heights)) {
    for (const row of warning.river_heights) {
      if (
        row &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        typeof row.location === "string"
      ) {
        result.push(row.location);
      }
    }
  }
  return result;
}

export function warningMatchesLocations(
  warning: Record<string, unknown>,
  includes: readonly string[],
  excludes: readonly string[],
): boolean {
  if (!includes.length && !excludes.length) return true;
  const source = sourceLocations(warning)
    .map((part) => ` ${normalizedWords(part)} `)
    .join("|");
  const matches = (place: string): boolean => {
    const phrase = normalizedWords(place);
    return Boolean(phrase) && source.includes(` ${phrase} `);
  };
  return !excludes.some(matches) && (!includes.length || includes.some(matches));
}
