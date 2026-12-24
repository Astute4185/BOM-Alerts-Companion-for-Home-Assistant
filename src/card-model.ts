import { classifyWarningState, type WarningState } from "./warning-state.js";
import { normalizeLocations, warningMatchesLocations } from "./location-filter.js";

import { warningImages, type MediaHass } from "./warning-images.js";
import type { RiverHeight, WarningImage } from "./types.js";
import { riverHeights } from "./river-heights.js";

export const CARD_TYPE = "bom-alerts-card";
export type CardMode = "badge" | "compact" | "summary" | "detailed";
export type TapAction = "none" | "navigate" | "more-info";

export const APPEARANCE_OPTIONS = [
  ["show_warning_count", "Show warning count"],
  ["hide_when_clear", "Hide when no warnings are active"],
  ["show_warning_icons", "Show warning type icons"],
] as const;

/** Shared date controls for Summary and Detailed. */
export const TIMING_OPTIONS = [
  ["show_issue_time", "Show issue date and time"],
  ["show_expiry_time", "Show expiry date and time"],
] as const;

/** Detailed-mode content controls. */
export const DETAIL_OPTIONS = [
  ["show_summary", "Show summary"],
  ["show_details", "Show warning details"],
  ["show_safety_advice", "Show safety advice"],
  ["show_validity", "Show validity and next update"],
  ["show_river_heights", "Show river-height observations"],
] as const;

export const GRAPHIC_OPTIONS = [
  ["show_images", "Show warning graphics"],
  ["prefer_cached_images", "Prefer cached images (fallback to online)"],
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
  tap_action: TapAction;
  show_warning_count: boolean;
  hide_when_clear: boolean;
  show_warning_icons: boolean;
  active_icon: string;
  accent_color: string;
  show_summary: boolean;
  show_details: boolean;
  show_safety_advice: boolean;
  show_timestamps: boolean;
  show_issue_time?: boolean;
  show_expiry_time?: boolean;
  show_validity: boolean;
  collapse_safety_advice: boolean;
  show_river_heights: boolean;
  show_images: boolean;
  prefer_cached_images: boolean;
  include_locations: string[];
  exclude_locations: string[];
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
  type: string;
  icon: string;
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
  riverHeights: RiverHeight[];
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

export function validActiveIcon(value: string): boolean {
  return value === "" || /^mdi:[a-z0-9-]+$/.test(value);
}

export function validAccentColor(value: string): boolean {
  return value === "" || /^#[a-f0-9]{6}$/i.test(value);
}

export function normalizeCardConfig(input: Record<string, unknown>): CardConfig {
  const entity = text(input.entity);
  const mode = input.mode ?? "compact";
  const navigationPath = text(input.navigation_path);
  if (entity && !/^sensor\.[a-z0-9_]+$/.test(entity)) {
    throw new Error("Select a sensor entity.");
  }
  if (mode !== "badge" && mode !== "compact" && mode !== "summary" && mode !== "detailed") {
    throw new Error("Select badge, compact, summary or detailed mode.");
  }
  if (!validNavigation(navigationPath)) {
    throw new Error("Enter a local dashboard path or popup fragment.");
  }
  for (const key of [
    ...[...DETAIL_OPTIONS, ...TIMING_OPTIONS, ...GRAPHIC_OPTIONS, ...APPEARANCE_OPTIONS].map(
      ([key]) => key,
    ),
    "show_timestamps",
    "collapse_safety_advice",
  ]) {
    if (input[key] !== undefined && typeof input[key] !== "boolean") {
      throw new Error(`${key} must be true or false.`);
    }
  }
  const tapAction = input.tap_action ?? "none";
  if (tapAction !== "none" && tapAction !== "navigate" && tapAction !== "more-info") {
    throw new Error("Select none, navigate or more-info tap action.");
  }
  const activeIcon = text(input.active_icon);
  if (!validActiveIcon(activeIcon)) {
    throw new Error("Enter an MDI icon, for example mdi:weather-lightning.");
  }
  const accentColor = text(input.accent_color);
  if (!validAccentColor(accentColor)) {
    throw new Error("Enter a six-digit hex colour, for example #b7791f.");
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
    tap_action: tapAction,
    show_warning_count: input.show_warning_count !== false,
    hide_when_clear: input.hide_when_clear === true,
    show_warning_icons: input.show_warning_icons !== false,
    active_icon: activeIcon,
    accent_color: accentColor,
    show_summary: input.show_summary !== false,
    show_details: input.show_details !== false,
    show_safety_advice: input.show_safety_advice !== false,
    show_timestamps: input.show_timestamps !== false,
    ...(typeof input.show_issue_time === "boolean"
      ? { show_issue_time: input.show_issue_time }
      : {}),
    ...(typeof input.show_expiry_time === "boolean"
      ? { show_expiry_time: input.show_expiry_time }
      : {}),
    show_validity:
      typeof input.show_validity === "boolean"
        ? input.show_validity
        : input.show_timestamps !== false,
    collapse_safety_advice: input.collapse_safety_advice === true,
    show_river_heights: input.show_river_heights !== false,
    show_images: input.show_images !== false,
    prefer_cached_images: input.prefer_cached_images !== false,
    include_locations: normalizeLocations(input.include_locations, "Include locations"),
    exclude_locations: normalizeLocations(input.exclude_locations, "Exclude locations"),
    image_presentation: imagePresentation,
    slideshow: input.slideshow === true,
    slideshow_interval: interval,
    show_image_captions: input.show_image_captions !== false,
    allow_full_size: input.allow_full_size !== false,
    show_image_controls: input.show_image_controls !== false,
  };
}

/** Preserve legacy mode defaults until the user explicitly selects a date option. */
export function timingVisibility(config: CardConfig): {
  show_issue_time: boolean;
  show_expiry_time: boolean;
} {
  return {
    show_issue_time:
      config.show_issue_time ?? (config.mode !== "detailed" || config.show_timestamps),
    show_expiry_time:
      config.show_expiry_time ?? (config.mode === "detailed" && config.show_timestamps),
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
    if (typeof item !== "string" && (!item || typeof item !== "object" || Array.isArray(item)))
      continue;
    const url = safeWarningUrl(typeof item === "string" ? item : item.url);
    if (!url) continue;
    const title = typeof item === "string" ? new URL(url).hostname : text(item.title);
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

/** Match the notification blueprint's cancellation policy; mixed codes may remain active. */
function isCancelled(warning: Record<string, unknown>): boolean {
  const issue = text(warning.issue_type).toLowerCase();
  const phase = text(warning.phase).toLowerCase();
  const severity: unknown[] = Array.isArray(warning.severity_code) ? warning.severity_code : [];
  const codes = severity
    .filter((code) => typeof code === "string")
    .map((code) => code.trim().toUpperCase());
  const allCancel =
    codes.length > 0 && codes.length === severity.length && codes.every((code) => code === "CAN");
  const mixedCancel = codes.includes("CAN") && !allCancel;
  // An explicit cancellation phase can describe only some affected areas.
  // Never discard an authoritative list record containing active severity codes.
  return !mixedCancel && (issue === "cancel" || allCancel || phase === "cancelled");
}

/** Do not display all-clear when the entity or warning list is invalid. */
export function cardView(
  entity?: HassState,
  config?: Pick<CardConfig, "include_locations" | "exclude_locations">,
): CardView {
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
    if (isCancelled(warning)) continue;
    if (
      config &&
      !warningMatchesLocations(warning, config.include_locations, config.exclude_locations)
    )
      continue;
    warnings.push({
      id,
      type: text(warning.type),
      icon: validActiveIcon(text(warning.icon)) ? text(warning.icon) : "",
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
      riverHeights: riverHeights(warning.river_heights),
    });
  }
  return { status: warnings.length === 0 ? "clear" : "active", warnings };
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

/** Icons describe the source warning type, not inferred severity. */
export function warningIcon(type: string): string {
  switch (type) {
    case "flood_watch":
    case "flood_warning":
      return "mdi:home-flood";
    case "heatwave_warning":
      return "mdi:thermometer-high";
    case "severe_thunderstorm_warning":
      return "mdi:weather-lightning";
    case "tropical_cyclone_warning":
    case "tropical_cyclone_watch":
      return "mdi:weather-hurricane";
    case "fire_weather_warning":
      return "mdi:fire";
    default:
      return "mdi:alert-outline";
  }
}

export function statusIcon(view: CardView, config: CardConfig): string {
  if (view.status === "unavailable") return "mdi:alert-circle-outline";
  if (view.status === "clear") return "mdi:check-circle-outline";
  if (config.active_icon) return config.active_icon;
  const icons = new Set(view.warnings.map((warning) => warning.icon || warningIcon(warning.type)));
  return config.show_warning_icons && icons.size === 1
    ? (icons.values().next().value ?? "mdi:alert-outline")
    : "mdi:alert-outline";
}

export function cardHidden(view: CardView, config: CardConfig, preview: boolean): boolean {
  return config.hide_when_clear && view.status === "clear" && !preview;
}
