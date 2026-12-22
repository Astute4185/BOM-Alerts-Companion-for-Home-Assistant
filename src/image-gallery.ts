import type { CardConfig, CardHass } from "./card-model.js";
import type { WarningImage } from "./types.js";
import { loadWarningImage } from "./warning-images.js";

const TAG = "bom-alerts-image-gallery";
const styles = `
  :host { display: block; margin-top: 14px; min-width: 0; }
  [hidden] { display: none !important; }
  figure { margin: 0; min-width: 0; position: relative; }
  .frame { touch-action: pan-y pinch-zoom; min-width: 0; }
  img { display: block; width: 100%; max-height: 440px; object-fit: contain; }
  /* Reserve a viewport through decoding and across different image proportions. */
  .frame.stable { position: relative; aspect-ratio: 4 / 3; max-height: 440px; }
  .frame.stable > img, .frame.stable > .enlarge { position: absolute; inset: 0; width: 100%; height: 100%; }
  .frame.stable img { height: 100%; object-fit: contain; }
  button { font: inherit; cursor: pointer; min-height: 44px; border-radius: 6px;
    color: var(--primary-text-color); background: var(--card-background-color, transparent);
    border: 1px solid var(--divider-color, #888); padding: 6px 10px; }
  .enlarge { display: block; width: 100%; padding: 0; border: none; background: transparent; }
  figcaption, .status { color: var(--secondary-text-color); font-size: .85rem;
    white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0; }
  figcaption:empty, .status:empty { display: none; }
  figcaption { display: grid; }
  figcaption > span { grid-area: 1 / 1; min-width: 0; }
  figcaption > span[aria-hidden="true"] { visibility: hidden; }
  .status.loading { position: absolute; top: 8px; left: 8px; right: 8px; margin: 0;
    pointer-events: none; }
  .controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  .position { font-size: .85rem; flex: 1 1 100%; }
  dialog { max-width: 95vw; max-height: 95dvh; box-sizing: border-box; overflow: auto;
    color: var(--primary-text-color); background: var(--card-background-color, #fff); border: 0; }
  dialog::backdrop { background: #000b; }
  dialog img { width: auto; max-width: 100%; max-height: 82dvh; height: auto; margin: auto; }
`;

function node<K extends keyof HTMLElementTagNameMap>(tag: K, text = ""): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  return result;
}

function button(label: string, action: () => void): HTMLButtonElement {
  const result = node("button", label);
  result.type = "button";
  result.addEventListener("click", action);
  return result;
}

/** One gallery per warning. Fetch only the current frame; keep text independent. */
export class WarningImageGallery extends HTMLElement {
  private root = this.attachShadow({ mode: "open" });
  private frame = node("div");
  private caption = node("figcaption");
  private status = node("p");
  private controls = node("div");
  private position = node("span");
  private previous = button("Previous", () => this.navigate(-1));
  private next = button("Next", () => this.navigate(1));
  private play = button("Play slideshow", () => this.togglePlay());
  private retry = button("Retry graphics", () => {
    this.failed.clear();
    if (!this.carousel || !this.selected) this.selected = this.images[0]?.sequence ?? 0;
    this.renderFrame();
  });
  private dialog = node("dialog");
  private dialogImage = node("img");
  private images: WarningImage[] = [];
  private config?: CardConfig;
  private hass: CardHass | undefined;
  private selected = 0;
  private failed = new Set<number>();
  private playing = false;
  private active = false;
  private signature = "";
  private generation = 0;
  private objectUrl = "";
  private request?: AbortController;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private timeout: ReturnType<typeof setTimeout> | undefined;
  private touchStart: { x: number; y: number } | undefined;
  private readonly visibility = () => this.schedule();

  constructor() {
    super();
    const style = node("style", styles);
    const figure = node("figure");
    figure.setAttribute("aria-label", "Warning graphics");
    this.frame.className = "frame";
    this.status.className = "status";
    this.status.setAttribute("role", "status");
    this.controls.className = "controls";
    this.position.className = "position";
    this.controls.append(this.position, this.previous, this.next, this.play);
    figure.append(this.frame, this.caption, this.status, this.controls, this.retry);
    this.dialog.setAttribute("aria-label", "Full-size warning graphic");
    this.dialog.append(
      button("Close image", () => this.dialog.close()),
      this.dialogImage,
    );
    this.dialog.addEventListener("close", () => this.dialogImage.removeAttribute("src"));
    this.root.append(style, figure, this.dialog);
    figure.addEventListener("keydown", (event) => {
      if (this.carousel && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        event.stopPropagation();
        this.navigate(event.key === "ArrowLeft" ? -1 : 1);
      }
    });
    this.frame.addEventListener(
      "touchstart",
      (event) => {
        const touch = event.touches[0];
        this.touchStart =
          touch && event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : undefined;
      },
      { passive: true },
    );
    this.frame.addEventListener(
      "touchend",
      (event) => {
        const start = this.touchStart;
        this.touchStart = undefined;
        const touch = event.changedTouches[0];
        if (!start || !touch || !this.carousel) return;
        const x = touch.clientX - start.x;
        const y = touch.clientY - start.y;
        if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) this.navigate(x < 0 ? 1 : -1);
      },
      { passive: true },
    );
    this.frame.addEventListener("touchcancel", () => {
      this.touchStart = undefined;
    });
  }

  setData(images: WarningImage[], config: CardConfig, hass: CardHass | undefined): void {
    this.hass = hass;
    const signature = JSON.stringify([
      images,
      config.mode,
      config.image_presentation,
      config.slideshow,
      config.slideshow_interval,
      config.show_image_captions,
      config.allow_full_size,
      config.show_image_controls,
      config.prefer_cached_images,
    ]);
    if (signature === this.signature) return;
    const wasPlaying = this.config?.slideshow;
    this.config = config;
    this.images = images;
    this.signature = signature;
    this.failed.clear();
    if (!config.slideshow) this.playing = false;
    else if (!wasPlaying)
      this.playing = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!this.carousel || !images.some((image) => image.sequence === this.selected)) {
      this.selected = images[0]?.sequence ?? 0;
    }
    if (this.active) this.renderFrame();
  }

  connectedCallback(): void {
    if (this.active) return;
    this.active = true;
    document.addEventListener("visibilitychange", this.visibility);
    this.renderFrame();
  }

  disconnectedCallback(): void {
    // The parent card moves existing galleries during a synchronous text render.
    // Clean up only when truly detached, not when moved within the same card.
    queueMicrotask(() => {
      if (this.isConnected) return;
      this.active = false;
      document.removeEventListener("visibilitychange", this.visibility);
      this.cancel();
      this.frame.replaceChildren();
    });
  }

  private get carousel(): boolean {
    return (
      this.config?.image_presentation === "carousel" ||
      (this.config?.image_presentation === "auto" && this.config.mode === "detailed")
    );
  }

  private get available(): WarningImage[] {
    return this.images.filter((image) => !this.failed.has(image.sequence));
  }

  private cancel(): void {
    this.generation++;
    clearTimeout(this.timer);
    clearTimeout(this.timeout);
    this.request?.abort();
    if (this.dialog.open) this.dialog.close();
    this.dialogImage.removeAttribute("src");
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = "";
  }

  private navigate(direction: number, manual = true): void {
    if (manual) this.playing = false;
    const images = this.available;
    if (!this.carousel || images.length < 2) return;
    const index = images.findIndex((image) => image.sequence === this.selected);
    this.selected = images[(index + direction + images.length) % images.length]!.sequence;
    this.renderFrame();
  }

  private togglePlay(): void {
    this.playing = !this.playing;
    this.updateControls();
    this.schedule();
  }

  private updateControls(): void {
    const images = this.available;
    const index = images.findIndex((image) => image.sequence === this.selected);
    const multiple = this.carousel && images.length > 1;
    this.controls.hidden = !multiple;
    this.previous.hidden = this.next.hidden = !this.config?.show_image_controls;
    this.play.hidden = !this.config?.slideshow;
    this.play.textContent = this.playing ? "Pause slideshow" : "Play slideshow";
    this.position.textContent = `Image ${index + 1} of ${images.length} · Source ${this.selected}`;
    this.frame.tabIndex = multiple ? 0 : -1;
    this.frame.setAttribute("aria-label", this.position.textContent);
    this.retry.hidden = this.failed.size === 0;
  }

  private schedule(): void {
    clearTimeout(this.timer);
    if (
      this.active &&
      this.isConnected &&
      !document.hidden &&
      this.frame.querySelector("img") &&
      this.playing &&
      this.config?.slideshow &&
      this.carousel &&
      this.available.length > 1 &&
      !this.dialog.open
    ) {
      this.timer = setTimeout(() => this.navigate(1, false), this.config.slideshow_interval * 1000);
    }
  }

  private fail(generation: number): void {
    if (generation !== this.generation || !this.active) return;
    const failedSequence = this.selected;
    this.failed.add(failedSequence);
    const remaining = this.available;
    this.selected =
      (this.carousel ? remaining.find((image) => image.sequence > failedSequence) : undefined)
        ?.sequence ??
      remaining[0]?.sequence ??
      0;
    this.renderFrame();
  }

  private renderCaption(image: WarningImage | undefined, stable: boolean): void {
    this.caption.replaceChildren();
    if (!image || !this.config?.show_image_captions) return;
    // Reserve the tallest caption at the current width without exposing inactive text.
    const candidates = stable ? this.images : [image];
    for (const candidate of candidates) {
      const text = [...new Set([candidate.title, candidate.caption].filter(Boolean))].join("\n");
      if (!text) continue;
      const caption = node("span", text);
      if (candidate.sequence !== image.sequence) caption.setAttribute("aria-hidden", "true");
      this.caption.append(caption);
    }
  }

  private renderFrame(): void {
    this.cancel();
    this.frame.replaceChildren();
    const image =
      this.available.find((item) => item.sequence === this.selected) ?? this.available[0];
    this.selected = image?.sequence ?? 0;
    const stable = this.carousel && this.images.length > 1;
    this.frame.classList.toggle("stable", stable);
    this.renderCaption(image, stable);
    this.updateControls();
    this.status.classList.toggle("loading", stable && Boolean(image) && !this.failed.size);
    this.status.textContent = !image
      ? "Warning graphics unavailable"
      : this.failed.size
        ? "Some warning graphics are unavailable."
        : "Loading warning graphic…";
    if (!image || !this.active) return;
    const generation = this.generation;
    const request = new AbortController();
    this.request = request;
    this.timeout = setTimeout(() => this.fail(generation), 15000);
    let decoded: { url: string; graphic: HTMLImageElement } | undefined;
    void loadWarningImage(
      this.hass,
      image,
      request.signal,
      this.config?.prefer_cached_images,
      async (blob) => {
        // A valid MIME response can still contain undecodable bytes. Treat that
        // source as failed before giving up on the whole carousel position.
        const url = URL.createObjectURL(blob);
        const graphic = node("img");
        graphic.alt = image.alt_text || image.title || `Warning graphic ${image.sequence}`;
        graphic.src = url;
        try {
          await graphic.decode();
          if (
            request.signal.aborted ||
            generation !== this.generation ||
            !this.active ||
            !this.isConnected
          )
            throw new Error("Image request cancelled");
          decoded = { url, graphic };
        } catch (error) {
          URL.revokeObjectURL(url);
          throw error;
        }
      },
    )
      .then(() => {
        if (generation !== this.generation || !this.active || !this.isConnected) {
          if (decoded) URL.revokeObjectURL(decoded.url);
          return;
        }
        if (!decoded) throw new Error("Image decoding failed");
        this.objectUrl = decoded.url;
        const graphic = decoded.graphic;
        clearTimeout(this.timeout);
        if (this.config?.allow_full_size) {
          const enlarge = button("", () => {
            this.playing = false;
            this.updateControls();
            this.schedule();
            this.dialogImage.alt = graphic.alt;
            this.dialogImage.src = this.objectUrl;
            this.dialog.showModal();
          });
          enlarge.className = "enlarge";
          enlarge.setAttribute("aria-label", `Enlarge ${graphic.alt}`);
          enlarge.append(graphic);
          this.frame.append(enlarge);
        } else this.frame.append(graphic);
        this.status.classList.remove("loading");
        this.status.textContent = this.failed.size ? "Some warning graphics are unavailable." : "";
        this.schedule();
      })
      .catch(() => this.fail(generation));
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, WarningImageGallery);
