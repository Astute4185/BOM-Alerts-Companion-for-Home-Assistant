import {
  CARD_TYPE,
  cardView,
  issueLabel,
  normalizeCardConfig,
  warningSensorOptions,
  type CardConfig,
  type CardHass,
  type CardWarning,
  type HassState,
} from "./card-model.js";
import "./editor.js";
import "./image-gallery.js";
import type { WarningImageGallery } from "./image-gallery.js";

const styles = `
  :host { display: block; min-width: 0; }
  ha-card { padding: 16px; box-sizing: border-box; min-width: 0; color: var(--primary-text-color); }
  header { display: flex; align-items: center; gap: 10px; }
  ha-icon { flex: 0 0 auto; color: var(--secondary-text-color); }
  header.active ha-icon { color: var(--warning-color, #b7791f); }
  h2 { flex: 1; margin: 0; font-size: 1.1rem; font-weight: 600; overflow-wrap: anywhere; }
  .count { font-weight: 600; color: var(--primary-text-color); }
  .status { margin: 12px 0 0; color: var(--secondary-text-color); }
  article { padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--divider-color, #8884); }
  h3 { margin: 0; font-size: 1rem; font-weight: 500; overflow-wrap: anywhere; }
  p { margin: 6px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  section, details { margin-top: 14px; min-width: 0; }
  h4 { font-size: .9rem; margin: 0; font-weight: 600; overflow-wrap: anywhere; }
  details > summary { cursor: pointer; font-weight: 600; min-height: 44px; align-content: center; }
  .safety { padding: 12px; border-inline-start: 3px solid var(--warning-color, #b7791f);
      background: var(--secondary-background-color, transparent); border-radius: 4px; }
  .metadata { margin: 10px 0 0; font-size: .85rem; color: var(--secondary-text-color); }
  .metadata p { margin-top: 4px; }
  .references a { display: flex; overflow-wrap: anywhere; min-width: 0; }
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

function renderDetailed(
  row: HTMLElement,
  warning: CardWarning,
  config: CardConfig,
  expanded: boolean,
): void {
  const metadata = element("div");
  metadata.className = "metadata";
  if (warning.warningNumber !== undefined) {
    metadata.append(element("p", `Warning number: ${warning.warningNumber}`));
  }
  if (config.show_timestamps) {
    const issued = issueLabel(warning.issueTime);
    const expiry = issueLabel(warning.expiryTime);
    for (const [label, value] of [
      ["Issued", issued],
      ["Expires", expiry],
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
    row.append(textSection("Safety advice", warning.safetyAdvice, "safety"));
  }
  if (config.show_details && warning.details) {
    const details = element("details");
    details.open = expanded;
    details.append(element("summary", "Warning details"), element("p", warning.details));
    row.append(details);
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

  private get entity(): HassState | undefined {
    return this.config ? this.currentHass?.states[this.config.entity] : undefined;
  }

  connectedCallback(): void {
    this.render();
  }

  getCardSize(): number {
    const count = cardView(this.entity).warnings.length;
    const mode = this.config?.mode;
    return 2 + count * (mode === "detailed" ? 6 : mode === "summary" ? 2 : 1);
  }

  getGridOptions() {
    // Leave rows unconstrained for long warning text in native Sections.
    return { columns: 12, min_columns: 3, min_rows: 1 };
  }

  private render(preserveExpansion = false): void {
    if (!this.config) return;
    const expansion = new Map<string, boolean>();
    if (preserveExpansion) {
      for (const row of this.root.querySelectorAll<HTMLElement>("article")) {
        const details = row.querySelector("details");
        if (row.dataset.warningId && details) expansion.set(row.dataset.warningId, details.open);
      }
    }
    this.renderedEntity = this.entity;
    const view = cardView(this.entity);
    const style = element("style", styles);
    const card = document.createElement("ha-card");
    const header = element("header");
    header.className = view.status;
    const icon = document.createElement("ha-icon");
    icon.setAttribute(
      "icon",
      view.status === "active" ? "mdi:alert-outline" : "mdi:weather-cloudy",
    );
    icon.setAttribute("aria-hidden", "true");
    header.append(icon, element("h2", this.config.title));
    if (view.status !== "unavailable") {
      const count = element("span", String(view.warnings.length));
      count.className = "count";
      count.setAttribute("aria-label", `${view.warnings.length} active warnings`);
      header.append(count);
    }
    card.append(header);
    if (view.status !== "active") {
      const message = !this.config.entity
        ? "Select a BOM warning sensor."
        : view.status === "clear"
          ? "No active warnings"
          : "Warning data unavailable";
      const status = element("p", message);
      status.className = "status";
      card.append(status);
    }
    const nextGalleries = new Map<string, WarningImageGallery>();
    for (const warning of view.warnings) {
      const row = element("article");
      row.dataset.warningId = warning.id;
      row.append(element("h3", warning.title));
      if (this.config.mode === "summary") {
        if (warning.summary) row.append(element("p", warning.summary));
        const issued = issueLabel(warning.issueTime);
        if (issued) {
          const timestamp = element("p", `Issued: ${issued}`);
          timestamp.className = "issued";
          row.append(timestamp);
        }
      }
      if (this.config.mode === "detailed") {
        renderDetailed(row, warning, this.config, expansion.get(warning.id) ?? true);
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
    if (this.config.navigation_path) {
      const link = element("a", "View warnings");
      link.href = this.config.navigation_path;
      card.append(link);
    }
    this.galleries = nextGalleries;
    this.root.replaceChildren(style, card);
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
    description: "Active Bureau of Meteorology warnings in compact, summary or detailed mode.",
    preview: true,
  });
}
