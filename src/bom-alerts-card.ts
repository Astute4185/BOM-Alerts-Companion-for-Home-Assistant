import {
  CARD_TYPE,
  cardView,
  issueLabel,
  normalizeCardConfig,
  warningSensorOptions,
  type CardConfig,
  type CardHass,
  type HassState,
} from "./card-model.js";
import "./editor.js";

const styles = `
  :host { display: block; min-width: 0; }
  ha-card { padding: 16px; box-sizing: border-box; color: var(--primary-text-color); }
  header { display: flex; align-items: center; gap: 10px; }
  ha-icon { flex: 0 0 auto; color: var(--secondary-text-color); }
  header.active ha-icon { color: var(--warning-color, #b7791f); }
  h2 { flex: 1; margin: 0; font-size: 1.1rem; font-weight: 600; overflow-wrap: anywhere; }
  .count { font-weight: 600; color: var(--primary-text-color); }
  .status { margin: 12px 0 0; color: var(--secondary-text-color); }
  article { padding-top: 12px; margin-top: 12px; border-top: 1px solid var(--divider-color, #8884); }
  h3 { margin: 0; font-size: 1rem; font-weight: 500; overflow-wrap: anywhere; }
  p { margin: 6px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  .issued { font-size: .8rem; color: var(--secondary-text-color); }
  a { display: inline-flex; align-items: center; min-height: 44px; margin-top: 8px;
      color: var(--primary-color, #03a9f4); font-weight: 500; }
`;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

export class BomAlertsCard extends HTMLElement {
  private config?: CardConfig;
  private currentHass?: CardHass;
  private renderedEntity: HassState | undefined;
  private root = this.attachShadow({ mode: "open" });

  static getConfigElement(): HTMLElement {
    return document.createElement(`${CARD_TYPE}-editor`);
  }

  static getStubConfig(hass?: CardHass) {
    const options = warningSensorOptions(hass);
    return { entity: options.length === 1 ? options[0] : "", mode: "compact" };
  }

  setConfig(input: Record<string, unknown>): void {
    this.config = normalizeCardConfig(input);
    this.render();
  }

  set hass(hass: CardHass) {
    this.currentHass = hass;
    if (this.entity !== this.renderedEntity) this.render();
  }

  private get entity(): HassState | undefined {
    return this.config ? this.currentHass?.states[this.config.entity] : undefined;
  }

  connectedCallback(): void {
    this.render();
  }

  getCardSize(): number {
    const count = cardView(this.entity).warnings.length;
    return 2 + count * (this.config?.mode === "summary" ? 2 : 1);
  }

  getGridOptions() {
    // Leave rows unconstrained for long warning text in native Sections.
    return { columns: 12, min_columns: 3, min_rows: 1 };
  }

  private render(): void {
    if (!this.config) return;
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
    for (const warning of view.warnings) {
      const row = element("article");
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
      card.append(row);
    }
    if (this.config.navigation_path) {
      const link = element("a", "View warnings");
      link.href = this.config.navigation_path;
      card.append(link);
    }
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
    description: "Active Bureau of Meteorology warnings in compact or summary mode.",
    preview: true,
  });
}
