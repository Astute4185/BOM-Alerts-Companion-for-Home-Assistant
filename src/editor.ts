import {
  CARD_TYPE,
  normalizeCardConfig,
  validNavigation,
  warningSensorOptions,
  type CardConfig,
  type CardHass,
} from "./card-model.js";

const styles = `
  :host { display: block; color: var(--primary-text-color); }
  label { display: block; margin: 12px 0 4px; font-weight: 500; }
  input, select { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px;
    font: inherit; color: var(--primary-text-color); background: var(--card-background-color, #fff);
    border: 1px solid var(--divider-color, #777); border-radius: 6px; }
  p { color: var(--secondary-text-color); font-size: .85rem; margin: 5px 0 12px; }
`;

export class BomAlertsCardEditor extends HTMLElement {
  private config?: CardConfig;
  private currentHass?: CardHass;
  private root = this.attachShadow({ mode: "open" });
  private entitySelect?: HTMLSelectElement;

  setConfig(input: Record<string, unknown>): void {
    this.config = normalizeCardConfig(input);
    this.render();
  }

  set hass(hass: CardHass) {
    this.currentHass = hass;
    this.updateEntities();
  }

  private updateEntities(): void {
    const select = this.entitySelect;
    if (!select || !this.config) return;
    const ids = warningSensorOptions(this.currentHass, this.config.entity);
    const options = ids.map((id) => {
      const name = this.currentHass?.states[id]?.attributes?.friendly_name;
      return [id, typeof name === "string" ? `${name} (${id})` : id] as const;
    });
    const desired = [["", "Select a warning sensor"], ...options];
    if (
      select.options.length !== desired.length ||
      desired.some(
        ([value, label], i) =>
          select.options[i]?.value !== value || select.options[i]?.text !== label,
      )
    ) {
      select.replaceChildren(...desired.map(([value, label]) => new Option(label, value)));
    }
    select.value = this.config.entity;
  }

  private change(key: string, value: string): void {
    if (!this.config) return;
    this.config = normalizeCardConfig({ ...this.config, [key]: value });
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: this.config },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private label(text: string, id: string): HTMLLabelElement {
    const label = document.createElement("label");
    label.textContent = text;
    label.htmlFor = id;
    return label;
  }

  private render(): void {
    if (!this.config) return;
    const style = document.createElement("style");
    style.textContent = styles;
    const entity = document.createElement("select");
    entity.id = "entity";
    entity.addEventListener("change", () => this.change("entity", entity.value));
    this.entitySelect = entity;
    const mode = document.createElement("select");
    mode.id = "mode";
    mode.append(new Option("Compact", "compact"), new Option("Summary", "summary"));
    mode.value = this.config.mode;
    mode.addEventListener("change", () => this.change("mode", mode.value));
    const title = document.createElement("input");
    title.id = "title";
    title.value = this.config.title;
    title.addEventListener("change", () => this.change("title", title.value));
    const navigation = document.createElement("input");
    navigation.id = "navigation";
    navigation.value = this.config.navigation_path;
    navigation.placeholder = "/dashboard-weather/warnings or #warnings";
    navigation.addEventListener("change", () => {
      const value = navigation.value.trim();
      navigation.setCustomValidity(
        validNavigation(value) ? "" : "Enter a local dashboard path or popup fragment.",
      );
      if (navigation.reportValidity()) this.change("navigation_path", value);
    });
    const help = document.createElement("p");
    help.textContent = "Optional: shows a View warnings link. Leave blank to omit it.";
    this.root.replaceChildren(
      style,
      this.label("Warning sensor", "entity"),
      entity,
      this.label("Presentation", "mode"),
      mode,
      this.label("Card title", "title"),
      title,
      this.label("Dashboard or popup link", "navigation"),
      navigation,
      help,
    );
    this.updateEntities();
  }
}

if (!customElements.get(`${CARD_TYPE}-editor`)) {
  customElements.define(`${CARD_TYPE}-editor`, BomAlertsCardEditor);
}
