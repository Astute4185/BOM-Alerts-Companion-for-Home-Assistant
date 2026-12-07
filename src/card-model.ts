import { classifyWarningState, type WarningState } from "./warning-state.js";

import { warningImages, type MediaHass } from "./warning-images.js";
import type { WarningImage } from "./types.js";

export const CARD_TYPE = "bom-alerts-card";
export type CardMode = "compact" | "summary" | "detailed";

/** Detailed-mode controls. Existing compact and summary modes are unchanged. */
export const DETAIL_OPTIONS = [
  ["show_summary", "Show summary"],
  ["show_details", "Show warning details"],
  ["show_safety_advice", "Show safety advice"],
  ["show_timestamps", "Show timing and validity"],
] as const;

export const GRAPHIC_OPTIONS = [
  ["show_images", "Show warning graphics"],
  ["slideshow", "Automatic slideshow"],
  ["show_image_captions", "Show image captions"],
  ["allow_full_size", "Allow full-size viewing"],
  ["show_image_controls", "Show previous/next buttons"],
] as const;

export type ImagePresentation = "auto" | "primary" | "carousel";

export interface CardConfig {
  type: string;
  entity: string;
  mode: CardMode;
  title: string;
  navigation_path: string;
  show_summary: boolean;
  show_details: boolean;
  show_safety_advice: boolean;
  show_timestamps: boolean;
  show_images: boolean;
  image_presentation: ImagePresentation;
  slideshow: boolean;
  slideshow_interval: number;
  show_image_captions: boolean;
  allow_full_size: boolean;
  show_image_controls: boolean;
  [key: string]: unknown;
}

export interface HassState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

export interface CardHass extends MediaHass {
  states: Record<string, HassState | undefined>;
}

export interface CardLink {
  title: string;
  url: string;
}

export interface CardWarning {
  id: string;
  title: string;
  summary: string;
  issueTime: string;
  bulletinSummary: string;
  weatherSituation: string;
  details: string;
  safetyAdvice: string;
  expiryTime: string;
  nextIssue: string;
  validityPeriod: string;
  warningNumber: number | undefined;
  warningUrl: string;
  referenceLinks: CardLink[];
  images: WarningImage[];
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
  if (mode !== "compact" && mode !== "summary" && mode !== "detailed") {
    throw new Error("Select compact, summary or detailed mode.");
  }
  if (!validNavigation(navigationPath)) {
    throw new Error("Enter a local dashboard path or popup fragment.");
  }
  for (const [key] of [...DETAIL_OPTIONS, ...GRAPHIC_OPTIONS]) {
    if (input[key] !== undefined && typeof input[key] !== "boolean") {
      throw new Error(`${key} must be true or false.`);
    }
  }
  const imagePresentation = input.image_presentation ?? "auto";
  const interval = input.slideshow_interval ?? 5;
  if (
    imagePresentation !== "auto" &&
    imagePresentation !== "primary" &&
    imagePresentation !== "carousel"
  ) {
    throw new Error("Select automatic, primary or carousel image presentation.");
  }
  if (
    typeof interval !== "number" ||
    !Number.isInteger(interval) ||
    interval < 2 ||
    interval > 60
  ) {
    throw new Error("Slideshow interval must be an integer from 2 to 60 seconds.");
  }
  return {
    ...input,
    type: `custom:${CARD_TYPE}`,
    entity,
    mode,
    title: text(input.title) || "BOM Warnings",
    navigation_path: navigationPath,
    show_summary: input.show_summary !== false,
    show_details: input.show_details !== false,
    show_safety_advice: input.show_safety_advice !== false,
    show_timestamps: input.show_timestamps !== false,
    show_images: input.show_images !== false,
    image_presentation: imagePresentation,
    slideshow: input.slideshow === true,
    slideshow_interval: interval,
    show_image_captions: input.show_image_captions !== false,
    allow_full_size: input.allow_full_size !== false,
    show_image_controls: input.show_image_controls !== false,
  };
}

/** Untrusted bulletin links must be absolute HTTPS URLs without credentials. */
export function safeWarningUrl(value: unknown): string {
  const url = text(value);
  if (!/^https:\/\/[^/?#]/i.test(url) || /[\s\\]/.test(url)) return "";
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password && parsed.hostname
      ? parsed.href
      : "";
  } catch {
    return "";
  }
}

function referenceLinks(value: unknown): CardLink[] {
  if (!Array.isArray(value)) return [];
  const links: CardLink[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const title = text(item.title);
    const url = safeWarningUrl(item.url);
    if (!title || !url || seen.has(url)) continue;
    seen.add(url);
    links.push({ title, url });
  }
  return links;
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
      bulletinSummary: text(warning.summary),
      weatherSituation: text(warning.weather_situation),
      details: text(warning.details),
      safetyAdvice: text(warning.safety_advice),
      expiryTime: text(warning.expiry_time),
      nextIssue: text(warning.next_issue),
      validityPeriod: text(warning.validity_period),
      warningNumber:
        typeof warning.warning_number === "number" && Number.isSafeInteger(warning.warning_number)
          ? warning.warning_number
          : undefined,
      warningUrl: safeWarningUrl(warning.warning_url),
      referenceLinks: referenceLinks(warning.reference_links),
      images: warningImages(warning.images),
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
