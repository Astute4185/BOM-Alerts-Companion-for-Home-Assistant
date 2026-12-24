import {
  CARD_TYPE,
  APPEARANCE_OPTIONS,
  DETAIL_OPTIONS,
  TIMING_OPTIONS,
  timingVisibility,
  GRAPHIC_OPTIONS,
  normalizeCardConfig,
  validNavigation,
  validActiveIcon,
  validAccentColor,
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
  fieldset { min-width: 0; margin: 12px 0; padding: 8px 12px; border: 1px solid var(--divider-color, #777); }
  fieldset[hidden] { display: none; }
  .toggle { display: flex; align-items: center; gap: 8px; min-height: 44px; margin: 0; }
  .toggle input { width: 20px; min-height: 20px; accent-color: var(--primary-color); }
  textarea { box-sizing: border-box; width: 100%; min-height: 86px; padding: 8px;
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

  private change(key: string, value: string | boolean | number | string[]): void {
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
    mode.append(
      new Option("Badge", "badge"),
      new Option("Compact", "compact"),
      new Option("Summary", "summary"),
      new Option("Detailed", "detailed"),
    );
    mode.value = this.config.mode;
    const content = document.createElement("fieldset");
    content.id = "detail-options";
    const legend = document.createElement("legend");
    legend.textContent = "Detailed content";
    content.append(legend);
    content.hidden = mode.value !== "detailed";
    for (const [key, labelText] of DETAIL_OPTIONS) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = key;
      checkbox.checked = this.config[key];
      checkbox.addEventListener("change", () => this.change(key, checkbox.checked));
      const label = this.label(labelText, key);
      label.className = "toggle";
      label.prepend(checkbox);
      content.append(label);
    }
    const collapseSafety = document.createElement("input");
    collapseSafety.type = "checkbox";
    collapseSafety.id = "collapse_safety_advice";
    collapseSafety.checked = this.config.collapse_safety_advice;
    collapseSafety.addEventListener("change", () =>
      this.change("collapse_safety_advice", collapseSafety.checked),
    );
    const collapseLabel = this.label(
      "Make safety advice collapsible (initially collapsed)",
      collapseSafety.id,
    );
    collapseLabel.className = "toggle";
    collapseLabel.prepend(collapseSafety);
    content.append(collapseLabel);
    const timing = document.createElement("fieldset");
    timing.id = "timing-options";
    const timingLegend = document.createElement("legend");
    timingLegend.textContent = "Warning dates";
    timing.append(timingLegend);
    timing.hidden = mode.value === "compact" || mode.value === "badge";
    const initialTiming = timingVisibility(this.config);
    const timingChecks = TIMING_OPTIONS.map(([key, labelText]) => {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = key;
      checkbox.checked = initialTiming[key];
      checkbox.addEventListener("change", () => this.change(key, checkbox.checked));
      const label = this.label(labelText, key);
      label.className = "toggle";
      label.prepend(checkbox);
      timing.append(label);
      return [key, checkbox] as const;
    });
    const graphics = document.createElement("fieldset");
    graphics.id = "graphic-options";
    const graphicsLegend = document.createElement("legend");
    graphicsLegend.textContent = "Warning graphics";
    graphics.append(graphicsLegend);
    graphics.hidden = mode.value === "compact" || mode.value === "badge";
    for (const [key, labelText] of GRAPHIC_OPTIONS) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = key;
      checkbox.checked = this.config[key];
      checkbox.addEventListener("change", () => this.change(key, checkbox.checked));
      const label = this.label(labelText, key);
      label.className = "toggle";
      label.prepend(checkbox);
      graphics.append(label);
    }
    const imageMode = document.createElement("select");
    imageMode.id = "image_presentation";
    imageMode.append(
      new Option("Automatic (primary in Summary, carousel in Detailed)", "auto"),
      new Option("Primary image", "primary"),
      new Option("Carousel", "carousel"),
    );
    imageMode.value = this.config.image_presentation;
    imageMode.addEventListener("change", () => this.change("image_presentation", imageMode.value));
    const interval = document.createElement("input");
    interval.id = "slideshow_interval";
    interval.type = "number";
    interval.min = "2";
    interval.max = "60";
    interval.step = "1";
    interval.required = true;
    interval.value = String(this.config.slideshow_interval);
    interval.addEventListener("change", () => {
      if (interval.reportValidity()) this.change("slideshow_interval", interval.valueAsNumber);
    });
    graphics.append(
      this.label("Image presentation", imageMode.id),
      imageMode,
      this.label("Slideshow interval (seconds)", interval.id),
      interval,
    );
    mode.addEventListener("change", () => {
      content.hidden = mode.value !== "detailed";
      graphics.hidden = mode.value === "compact" || mode.value === "badge";
      timing.hidden = mode.value === "compact" || mode.value === "badge";
      this.change("mode", mode.value);
      if (this.config) {
        const visibility = timingVisibility(this.config);
        for (const [key, checkbox] of timingChecks) checkbox.checked = visibility[key];
      }
    });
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
    const appearance = document.createElement("fieldset");
    const appearanceLegend = document.createElement("legend");
    appearanceLegend.textContent = "Appearance and visibility";
    appearance.append(appearanceLegend);
    for (const [key, labelText] of APPEARANCE_OPTIONS) {
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = key;
      checkbox.checked = this.config[key];
      checkbox.addEventListener("change", () => this.change(key, checkbox.checked));
      const label = this.label(labelText, key);
      label.className = "toggle";
      label.prepend(checkbox);
      appearance.append(label);
    }
    for (const [key, labelText, placeholder, validate, message] of [
      [
        "active_icon",
        "Active warning icon (optional)",
        "mdi:alert-outline",
        validActiveIcon,
        "Enter an MDI icon.",
      ],
      [
        "accent_color",
        "Active warning accent (optional)",
        "#b7791f",
        validAccentColor,
        "Enter a six-digit hex colour.",
      ],
    ] as const) {
      const input = document.createElement("input");
      input.id = key;
      input.value = this.config[key];
      input.placeholder = placeholder;
      input.addEventListener("change", () => {
        const value = input.value.trim();
        input.setCustomValidity(validate(value) ? "" : message);
        if (input.reportValidity()) this.change(key, value);
      });
      appearance.append(this.label(labelText, key), input);
    }
    const visibilityHelp = document.createElement("p");
    visibilityHelp.textContent =
      "Only confirmed clear states are hidden. Unavailable data and editor previews remain visible.";
    appearance.append(visibilityHelp);
    const locations = document.createElement("fieldset");
    locations.id = "location-options";
    const locationLegend = document.createElement("legend");
    locationLegend.textContent = "Named-location filtering";
    locations.append(locationLegend);
    for (const [key, labelText] of [
      ["include_locations", "Include locations (optional)"],
      ["exclude_locations", "Exclude locations (takes priority)"],
    ] as const) {
      const input = document.createElement("textarea");
      input.id = key;
      input.placeholder = "One place name per line, e.g. Noosa Heads";
      input.value = this.config[key].join("\n");
      input.addEventListener("change", () => {
        try {
          this.change(key, input.value.split(/\r?\n/));
          input.setCustomValidity("");
        } catch (error) {
          input.setCustomValidity(error instanceof Error ? error.message : "Invalid locations");
          input.reportValidity();
        }
      });
      locations.append(this.label(labelText, key), input);
    }
    const locationHelp = document.createElement("p");
    locationHelp.textContent =
      "Matches place names mentioned in warning titles, areas, summaries, details or river gauges. Not a geographic boundary check. Empty include list permits all places; exclude overrides include.";
    locations.append(locationHelp);
    const interaction = document.createElement("fieldset");
    const interactionLegend = document.createElement("legend");
    interactionLegend.textContent = "Interaction";
    interaction.append(interactionLegend);
    const tapAction = document.createElement("select");
    tapAction.id = "tap_action";
    tapAction.append(
      new Option("None (separate navigation link)", "none"),
      new Option("Navigate on header tap", "navigate"),
      new Option("Sensor more info on header tap", "more-info"),
    );
    tapAction.value = this.config.tap_action;
    tapAction.addEventListener("change", () => this.change("tap_action", tapAction.value));
    const help = document.createElement("p");
    help.textContent =
      "A local dashboard path or popup hash. Navigate uses the header as the link; other actions keep a separate View warnings link. Leave blank for no navigation.";
    interaction.append(
      this.label("Header tap action", tapAction.id),
      tapAction,
      this.label("Dashboard or popup link", "navigation"),
      navigation,
      help,
    );
    this.root.replaceChildren(
      style,
      this.label("Warning sensor", "entity"),
      entity,
      this.label("Presentation", "mode"),
      mode,
      this.label("Card title", "title"),
      title,
      appearance,
      locations,
      interaction,
      timing,
      content,
      graphics,
    );
    this.updateEntities();
  }
}

if (!customElements.get(`${CARD_TYPE}-editor`)) {
  customElements.define(`${CARD_TYPE}-editor`, BomAlertsCardEditor);
}
