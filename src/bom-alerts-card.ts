import {
  CARD_TYPE,
  cardView,
  cardHidden,
  statusIcon,
  warningIcon,
  issueLabel,
  timingVisibility,
  normalizeCardConfig,
  warningSensorOptions,
  type CardConfig,
  type CardHass,
  type CardWarning,
  type HassState,
} from "./card-model.js";
import { tendencyLabel } from "./river-heights.js";
import type { RiverHeight } from "./types.js";
import "./editor.js";
import "./image-gallery.js";
import type { WarningImageGallery } from "./image-gallery.js";

const styles = `
  :host { display: block; min-width: 0; }
  :host([hidden]) { display: none !important; }
  *, *::before, *::after { box-sizing: border-box; }
  ha-card { --bom-active-accent: var(--warning-color, #b7791f); padding: 16px;
      min-width: 0; color: var(--primary-text-color); }
  header { display: flex; align-items: center; gap: 10px; }
  ha-icon { flex: 0 0 auto; color: var(--secondary-text-color); }
  header.active ha-icon, .warning-heading ha-icon { color: var(--bom-active-accent); }
  header.unavailable ha-icon { color: var(--error-color, var(--secondary-text-color)); }
  .header-action { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0;
      text-align: start; font: inherit; color: inherit; background: none; border: 0;
      padding: 0; margin: 0; min-height: 44px; cursor: pointer; text-decoration: none; }
  .header-action:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 3px; border-radius: 4px; }
  .badge-card { padding: 8px 12px; }
  .badge-card header { min-height: 32px; justify-content: center; }
  .badge-card .header-action { justify-content: center; }
  .badge-card .badge-status { min-width: 0; font-size: .85rem; overflow-wrap: anywhere; }
  .badge-card .status { margin: 4px 0 0; font-size: .8rem; }
  .badge-card > a { margin-top: 0; }
  .warning-heading { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
  .warning-heading ha-icon { --mdc-icon-size: 20px; }
  .warning-heading h3 { min-width: 0; }
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden;
      clip-path: inset(50%); white-space: nowrap; }
  h2, .header-title { flex: 1; min-width: 0; margin: 0; font-size: 1.1rem; font-weight: 600; overflow-wrap: anywhere; }
  .count { font-weight: 600; color: var(--primary-text-color); }
  .status { margin: 12px 0 0; color: var(--secondary-text-color); }
  article { padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--divider-color, #8884); }
  h3 { margin: 0; font-size: 1rem; font-weight: 500; overflow-wrap: anywhere; }
  p { margin: 6px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  section, details { margin-top: 14px; min-width: 0; }
  h4 { font-size: .9rem; margin: 0; font-weight: 600; overflow-wrap: anywhere; }
  details > summary { cursor: pointer; font-weight: 600; min-height: 44px; align-content: center; }
  .safety { padding: 12px; border-inline-start: 3px solid var(--bom-active-accent);
      background: var(--secondary-background-color, transparent); border-radius: 4px; }
  .safety > summary { font-size: .9rem; }
  .safety > summary:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .metadata { margin: 10px 0 0; font-size: .85rem; color: var(--secondary-text-color); }
  .metadata p { margin-top: 4px; }
  .references a { display: flex; overflow-wrap: anywhere; min-width: 0; }
  .river-scroll { overflow-x: auto; max-width: 100%; margin-top: 8px; }
  .river-scroll:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: -2px; }
  .river-heights table { width: 100%; min-width: 300px; border-collapse: collapse;
      table-layout: fixed; font-size: .85rem; }
  .river-heights th, .river-heights td { text-align: start; vertical-align: top;
      padding: 8px 4px; overflow-wrap: anywhere; border-bottom: 1px solid var(--divider-color, #8884); }
  .river-heights thead th { color: var(--secondary-text-color); font-weight: 600; }
  .river-heights tbody th { font-weight: 500; }
  .river-heights th:first-child { width: 32%; }
  .river-heights td:nth-child(2) { font-variant-numeric: tabular-nums; }
  .issued { font-size: .8rem; color: var(--secondary-text-color); }
  a { display: inline-flex; align-items: center; min-height: 44px; margin-top: 8px;
      color: var(--primary-color, #03a9f4); font-weight: 500; overflow-wrap: anywhere; }
`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function textSection(label: string, text: string, className = ""): HTMLElement {
  const section = element("section");
  section.className = className;
  section.append(element("h4", label), element("p", text));
  return section;
}

function externalLink(title: string, url: string): HTMLAnchorElement {
  const link = element("a", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function renderRiverHeights(observations: RiverHeight[]): HTMLElement {
  const section = element("section");
  section.className = "river-heights";
  const scroll = element("div");
  scroll.className = "river-scroll";
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", "River-height observations (scrollable table)");
  const table = element("table");
  table.setAttribute("aria-label", "River-height observations");
  const head = element("thead");
  const headings = element("tr");
  for (const label of ["Location", "Height", "Tendency", "Observed"]) {
    const heading = element("th", label);
    heading.scope = "col";
    headings.append(heading);
  }
  head.append(headings);
  const body = element("tbody");
  for (const observation of observations) {
    const row = element("tr");
    const location = element("th", observation.location);
    location.scope = "row";
    row.append(location);
    for (const value of [
      `${observation.height} ${observation.unit}`,
      tendencyLabel(observation.tendency),
      observation.observation_time ?? "",
    ]) {
      const cell = element("td", value || "—");
      if (!value) cell.setAttribute("aria-label", "Not provided");
      row.append(cell);
    }
    body.append(row);
  }
  table.append(head, body);
  scroll.append(table);
  section.append(element("h4", "River heights"), scroll);
  return section;
}

interface ExpansionState {
  details: boolean;
  safety: boolean;
}

function renderTiming(container: HTMLElement, warning: CardWarning, config: CardConfig): void {
  const timing = timingVisibility(config);
  for (const [enabled, label, value] of [
    [timing.show_issue_time, "Issued", warning.issueTime],
    [timing.show_expiry_time, "Expires", warning.expiryTime],
  ] as const) {
    const formatted = enabled ? issueLabel(value) : "";
    if (formatted) {
      const timestamp = element("p", `${label}: ${formatted}`);
      if (config.mode === "summary") timestamp.className = "issued";
      container.append(timestamp);
    }
  }
}

function renderDetailed(
  row: HTMLElement,
  warning: CardWarning,
  config: CardConfig,
  expansion?: ExpansionState,
): void {
  const metadata = element("div");
  metadata.className = "metadata";
  if (warning.warningNumber !== undefined) {
    metadata.append(element("p", `Warning number: ${warning.warningNumber}`));
  }
  renderTiming(metadata, warning, config);
  if (config.show_validity) {
    for (const [label, value] of [
      ["Validity", warning.validityPeriod],
      ["Next update", warning.nextIssue],
    ]) {
      if (value) metadata.append(element("p", `${label}: ${value}`));
    }
  }
  if (metadata.childElementCount) row.append(metadata);
  if (config.show_summary && warning.bulletinSummary) {
    row.append(textSection("Summary", warning.bulletinSummary));
  }
  if (warning.weatherSituation) {
    row.append(textSection("Weather situation", warning.weatherSituation));
  }
  if (config.show_safety_advice && warning.safetyAdvice) {
    if (config.collapse_safety_advice) {
      const safety = element("details");
      safety.className = "safety";
      safety.open = expansion?.safety ?? false;
      safety.append(element("summary", "Safety advice"), element("p", warning.safetyAdvice));
      row.append(safety);
    } else {
      row.append(textSection("Safety advice", warning.safetyAdvice, "safety"));
    }
  }
  if (config.show_details && warning.details) {
    const details = element("details");
    details.className = "warning-details";
    details.open = expansion?.details ?? true;
    details.append(element("summary", "Warning details"), element("p", warning.details));
    row.append(details);
  }
  if (config.show_river_heights && warning.riverHeights.length) {
    row.append(renderRiverHeights(warning.riverHeights));
  }
  if (warning.warningUrl || warning.referenceLinks.length) {
    const references = element("section");
    references.className = "references";
    references.append(element("h4", "Further information"));
    if (warning.warningUrl) {
      references.append(externalLink("Official warning", warning.warningUrl));
    }
    for (const link of warning.referenceLinks) {
      if (link.url !== warning.warningUrl) references.append(externalLink(link.title, link.url));
    }
    row.append(references);
  }
}

export class BomAlertsCard extends HTMLElement {
  private config?: CardConfig;
  private currentHass?: CardHass;
  private renderedEntity: HassState | undefined;
  private root = this.attachShadow({ mode: "open" });
  // HA's hui-card keeps this element connected while hidden so state changes can restore it.
  readonly connectedWhileHidden = true;
  private isPreview = false;
  private galleries = new Map<string, WarningImageGallery>();

  static getConfigElement(): HTMLElement {
    return document.createElement(`${CARD_TYPE}-editor`);
  }

  static getStubConfig(hass?: CardHass) {
    const options = warningSensorOptions(hass);
    return { entity: options.length === 1 ? options[0] : "", mode: "compact" };
  }

  setConfig(input: Record<string, unknown>): void {
    this.config = normalizeCardConfig(input);
    this.galleries.clear();
    this.render();
  }

  set hass(hass: CardHass) {
    this.currentHass = hass;
    if (this.entity !== this.renderedEntity) this.render(true);
  }

  get preview(): boolean {
    return this.isPreview;
  }

  set preview(value: boolean) {
    if (this.isPreview === value) return;
    this.isPreview = value;
    this.render(true);
  }

  set editMode(value: boolean) {
    this.preview = value;
  }

  private get entity(): HassState | undefined {
    return this.config ? this.currentHass?.states[this.config.entity] : undefined;
  }

  connectedCallback(): void {
    this.render();
  }

  getCardSize(): number {
    const count = cardView(this.entity, this.config).warnings.length;
    const mode = this.config?.mode;
    if (mode === "badge") return 1;
    return 2 + count * (mode === "detailed" ? 6 : mode === "summary" ? 2 : 1);
  }

  getGridOptions() {
    if (this.config?.mode === "badge") return { columns: 4, min_columns: 3, min_rows: 1 };
    // Leave rows unconstrained for long warning text in native Sections.
    return { columns: 12, min_columns: 3, min_rows: 1 };
  }

  private render(preserveExpansion = false): void {
    if (!this.config) return;
    const expansion = new Map<string, ExpansionState>();
    if (preserveExpansion) {
      for (const row of this.root.querySelectorAll<HTMLElement>("article")) {
        if (row.dataset.warningId) {
          expansion.set(row.dataset.warningId, {
            details: row.querySelector<HTMLDetailsElement>("details.warning-details")?.open ?? true,
            safety: row.querySelector<HTMLDetailsElement>("details.safety")?.open ?? false,
          });
        }
      }
    }
    this.renderedEntity = this.entity;
    const view = cardView(this.entity, this.config);
    const style = element("style", styles);
    const card = document.createElement("ha-card");
    const config = this.config;
    const badge = config.mode === "badge";
    card.classList.toggle("badge-card", badge);
    if (config.accent_color) card.style.setProperty("--bom-active-accent", config.accent_color);
    const header = element("header");
    header.className = view.status;
    const icon = document.createElement("ha-icon");
    icon.setAttribute("icon", statusIcon(view, config));
    icon.setAttribute("aria-hidden", "true");
    // Keep the interactive target within the header, never around nested gallery/table controls.
    const navigate = config.tap_action === "navigate" && Boolean(config.navigation_path);
    const moreInfo = config.tap_action === "more-info" && Boolean(config.entity);
    const title = element(navigate || moreInfo ? "span" : "h2", config.title);
    title.className = badge ? "visually-hidden" : "header-title";
    let headerContent: HTMLElement = header;
    if (navigate) {
      const link = element("a");
      link.href = config.navigation_path;
      headerContent = link;
    } else if (moreInfo) {
      const button = element("button");
      button.type = "button";
      button.addEventListener("click", () => {
        this.dispatchEvent(
          new CustomEvent("hass-more-info", {
            detail: { entityId: config.entity },
            bubbles: true,
            composed: true,
          }),
        );
      });
      headerContent = button;
    }
    if (headerContent !== header) {
      headerContent.className = "header-action";
      const statusLabel =
        view.status === "unavailable"
          ? "Warning data unavailable"
          : view.status === "clear"
            ? "No active warnings"
            : config.show_warning_count
              ? `${view.warnings.length} active warnings`
              : "Active warnings";
      headerContent.setAttribute(
        "aria-label",
        `${config.title}: ${statusLabel}. ${navigate ? "View warnings" : "Sensor more info"}`,
      );
      header.append(headerContent);
    }
    headerContent.append(icon, title);
    if (view.status !== "unavailable" && config.show_warning_count) {
      const count = element("span", String(view.warnings.length));
      count.className = "count";
      count.setAttribute("aria-label", `${view.warnings.length} active warnings`);
      headerContent.append(count);
    } else if (badge && view.status === "active") {
      const status = element("span", "Active warnings");
      status.className = "badge-status";
      headerContent.append(status);
    }
    card.append(header);
    if (view.status !== "active") {
      const message = !config.entity
        ? "Select a BOM warning sensor."
        : view.status === "clear"
          ? this.entity?.state !== "0" &&
              (config.include_locations.length > 0 || config.exclude_locations.length > 0)
            ? "No warnings matching the configured locations"
            : "No active warnings"
          : "Warning data unavailable";
      const status = element("p", message);
      status.className = "status";
      card.append(status);
    }
    const nextGalleries = new Map<string, WarningImageGallery>();
    for (const warning of badge ? [] : view.warnings) {
      const row = element("article");
      row.dataset.warningId = warning.id;
      const heading = element("div");
      heading.className = "warning-heading";
      if (config.show_warning_icons) {
        const warningTypeIcon = document.createElement("ha-icon");
        warningTypeIcon.setAttribute("icon", warning.icon || warningIcon(warning.type));
        warningTypeIcon.setAttribute("aria-hidden", "true");
        heading.append(warningTypeIcon);
      }
      heading.append(element("h3", warning.title));
      row.append(heading);
      if (this.config.mode === "summary") {
        if (warning.summary) row.append(element("p", warning.summary));
        renderTiming(row, warning, config);
      }
      if (this.config.mode === "detailed") {
        renderDetailed(row, warning, config, expansion.get(warning.id));
      }
      if (this.config.mode !== "compact" && this.config.show_images && warning.images.length) {
        const gallery =
          this.galleries.get(warning.id) ??
          (document.createElement("bom-alerts-image-gallery") as WarningImageGallery);
        gallery.setData(warning.images, this.config, this.currentHass);
        nextGalleries.set(warning.id, gallery);
        row.append(gallery);
      }
      card.append(row);
    }
    if (this.config.navigation_path && !navigate) {
      const link = element("a", "View warnings");
      link.href = this.config.navigation_path;
      card.append(link);
    }
    this.galleries = nextGalleries;
    this.root.replaceChildren(style, card);
    const hidden = cardHidden(view, config, this.isPreview);
    if (this.hidden !== hidden) {
      this.hidden = hidden;
      this.dispatchEvent(
        new CustomEvent("card-visibility-changed", {
          detail: { value: !hidden },
          bubbles: true,
          composed: true,
        }),
      );
    }
  }
}

if (!customElements.get(CARD_TYPE)) customElements.define(CARD_TYPE, BomAlertsCard);

const registry = window as Window & {
  customCards?: { type: string; name: string; description: string; preview: boolean }[];
};
registry.customCards ??= [];
if (!registry.customCards.some((card) => card.type === CARD_TYPE)) {
  registry.customCards.push({
    type: CARD_TYPE,
    name: "BOM Alerts Card",
    description:
      "Active Bureau of Meteorology warnings in badge, compact, summary or detailed mode.",
    preview: true,
  });
}
