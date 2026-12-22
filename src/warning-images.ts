import type { WarningImage } from "./types.js";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const LOCAL_MEDIA = /^\/media\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+$/;
// The published product path is fixed; do not allow arbitrary hosts or URLs in HA state.
const BOM_PRODUCT = /^https:\/\/api\.bom\.gov\.au\/apikey\/v1\/products\/ID[A-Z][0-9]{5}$/;

export function isLocalMediaUrl(value: unknown): value is string {
  return typeof value === "string" && LOCAL_MEDIA.test(value);
}

export function isBomProductUrl(value: unknown): value is string {
  return typeof value === "string" && BOM_PRODUCT.test(value);
}

/** Accept current BOM URLs plus the previous local-only media format. */
export function warningImages(value: unknown): WarningImage[] {
  if (!Array.isArray(value)) return [];
  const images: WarningImage[] = [];
  const seen = new Set<number>();
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const { sequence, url, content_type } = item;
    if (
      !Number.isSafeInteger(sequence) ||
      sequence < 1 ||
      seen.has(sequence) ||
      (!isBomProductUrl(url) && !isLocalMediaUrl(url)) ||
      !IMAGE_TYPES.has(content_type)
    )
      continue;
    const image: WarningImage = { sequence, url, content_type };
    if (isLocalMediaUrl(item.local_url)) image.local_url = item.local_url;
    if (item.cache_status === "cached" || item.cache_status === "unavailable") {
      image.cache_status = item.cache_status;
    }
    for (const key of ["title", "alt_text", "caption"] as const) {
      const text = item[key];
      if (typeof text === "string" && text.trim()) image[key] = text.trim();
    }
    seen.add(sequence);
    images.push(image);
  }
  return images.sort((a, b) => a.sequence - b.sequence);
}

export interface MediaHass {
  callWS?: (message: { type: string; media_content_id: string }) => Promise<unknown>;
}

type ImageSource = { kind: "media" | "online"; url: string };

/** Per-image source order; cache_status does not prove a file is readable. */
export function imageSources(image: WarningImage, preferCached = true): ImageSource[] {
  const sources: ImageSource[] = [];
  if (isLocalMediaUrl(image.local_url)) sources.push({ kind: "media", url: image.local_url });
  if (isBomProductUrl(image.url)) sources.push({ kind: "online", url: image.url });
  else if (isLocalMediaUrl(image.url) && image.url !== image.local_url) {
    sources.push({ kind: "media", url: image.url });
  }
  if (!preferCached && sources.length > 1) sources.reverse();
  return sources;
}

/** Match the same local path returned by HA's authenticated media resolver. */
export function resolvedMediaUrl(value: unknown, image: WarningImage): string {
  const local = isLocalMediaUrl(image.local_url)
    ? image.local_url
    : isLocalMediaUrl(image.url)
      ? image.url
      : "";
  if (!local || !value || typeof value !== "object") return "";
  const { url, mime_type } = value as Record<string, unknown>;
  if (typeof url !== "string" || mime_type !== image.content_type) return "";
  if (!url.startsWith(`${local}?`) || /[\s\\#]/.test(url)) return "";
  const query = new URLSearchParams(url.slice(local.length + 1));
  return query.get("authSig") ? url : "";
}

async function fetchImage(
  url: string,
  image: WarningImage,
  signal: AbortSignal,
  online: boolean,
): Promise<Blob> {
  const response = await fetch(url, {
    signal,
    redirect: "error",
    cache: "no-store",
    ...(online ? { credentials: "omit" as const, mode: "cors" as const } : {}),
  });
  if (!response.ok || Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES) {
    await response.body?.cancel();
    throw new Error("Image request failed");
  }
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (mime !== image.content_type || !response.body) {
    await response.body?.cancel();
    throw new Error("Invalid image response");
  }
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let size = 0;
  try {
    while (true) {
      if (signal.aborted) throw new Error("Image request cancelled");
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE_BYTES) throw new Error("Image exceeds size limit");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!size || signal.aborted) throw new Error("Invalid image response");
  return new Blob(chunks, { type: mime });
}

async function loadMediaImage(
  hass: MediaHass | undefined,
  image: WarningImage,
  path: string,
  signal: AbortSignal,
): Promise<Blob> {
  if (!hass?.callWS) throw new Error("Media resolver unavailable");
  const result = await hass.callWS({
    type: "media_source/resolve_media",
    media_content_id: `media-source://media_source/${path.slice("/media/".length)}`,
  });
  // Check against the path actually resolved, not a different available fallback source.
  const url = resolvedMediaUrl(result, { ...image, local_url: path });
  if (!url || signal.aborted) throw new Error("Media resolution failed");
  return fetchImage(url, image, signal, false);
}

/** Try the preferred source, then the alternative; never leak HA credentials to BOM. */
export async function loadWarningImage(
  hass: MediaHass | undefined,
  image: WarningImage,
  signal: AbortSignal,
  preferCached = true,
  verifyImage?: (blob: Blob) => Promise<void>,
): Promise<Blob> {
  const sources = imageSources(image, preferCached);
  if (!sources.length || signal.aborted) throw new Error("No available image source");
  let lastError: unknown;
  for (const source of sources) {
    if (signal.aborted) break;
    try {
      const blob =
        source.kind === "media"
          ? await loadMediaImage(hass, image, source.url, signal)
          : await fetchImage(source.url, image, signal, true);
      if (verifyImage) await verifyImage(blob);
      if (signal.aborted) throw new Error("Image request cancelled");
      return blob;
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
      // One failed source does not invalidate the warning or skip its other source.
    }
  }
  throw lastError ?? new Error("Warning graphic unavailable");
}
