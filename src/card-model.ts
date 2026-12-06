import { classifyWarningState, type WarningState } from "./warning-state.js";

export const CARD_TYPE = "bom-alerts-card";
export type CardMode = "compact" | "summary";

export interface CardConfig {
  type: string;
  entity: string;
  mode: CardMode;
  title: string;
  navigation_path: string;
  [key: string]: unknown;
}

export interface HassState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

export interface CardHass {
  states: Record<string, HassState | undefined>;
}

export interface CardWarning {
  id: string;
  title: string;
  summary: string;
  issueTime: string;
}

export interface CardView {
  status: WarningState;
  warnings: CardWarning[];
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Only local dashboard paths and simple popup fragments; never external URLs. */
export function validNavigation(value: string): boolean {
  return (
    value === "" ||
    /^(?:\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*(?:#[A-Za-z0-9_-]+)?|#[A-Za-z0-9_-]+)$/.test(value)
  );
}

export function normalizeCardConfig(input: Record<string, unknown>): CardConfig {
  const entity = text(input.entity);
  const mode = input.mode ?? "compact";
  const navigationPath = text(input.navigation_path);
  if (entity && !/^sensor\.[a-z0-9_]+$/.test(entity)) {
    throw new Error("Select a sensor entity.");
  }
  if (mode !== "compact" && mode !== "summary") {
    throw new Error("Select compact or summary mode.");
  }
  if (!validNavigation(navigationPath)) {
    throw new Error("Enter a local dashboard path or popup fragment.");
  }
  return {
    ...input,
    type: `custom:${CARD_TYPE}`,
    entity,
    mode,
    title: text(input.title) || "BOM Warnings",
    navigation_path: navigationPath,
  };
}

/** Keep selected entities available for editing even if currently unavailable. */
export function warningSensorOptions(hass?: CardHass, selected = ""): string[] {
  const ids = Object.entries(hass?.states ?? {})
    .filter(
      ([id, state]) =>
        id.startsWith("sensor.") &&
        (Array.isArray(state?.attributes?.warnings) || /warnings?$/.test(id)),
    )
    .map(([id]) => id);
  if (selected && !ids.includes(selected)) ids.push(selected);
  return ids.sort();
}

/** Do not display all-clear when the entity or warning list is invalid. */
export function cardView(entity?: HassState): CardView {
  const items = entity?.attributes?.warnings;
  const status = classifyWarningState(entity?.state, items);
  if (status !== "active" || !Array.isArray(items)) {
    return { status, warnings: [] };
  }
  const warnings: CardWarning[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    const warning = item as Record<string, unknown>;
    const id = text(warning.id);
    const title = text(warning.title) || text(warning.short_title);
    if (!id || !title || ids.has(id)) return { status: "unavailable", warnings: [] };
    ids.add(id);
    warnings.push({
      id,
      title,
      summary: text(warning.summary) || text(warning.weather_situation) || text(warning.details),
      issueTime: text(warning.issue_time),
    });
  }
  return { status, warnings };
}

export function issueLabel(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
