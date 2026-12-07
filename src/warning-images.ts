import type { WarningImage } from "./types.js";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Only the canonical local media contract is supported. Never fetch arbitrary URLs. */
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
      typeof url !== "string" ||
      !/^\/media\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)+$/.test(url) ||
      !IMAGE_TYPES.has(content_type)
    )
      continue;
    const image: WarningImage = { sequence, url, content_type };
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

/** Match the same local path returned by HA's authenticated media resolver. */
export function resolvedMediaUrl(value: unknown, image: WarningImage): string {
  if (!value || typeof value !== "object") return "";
  const { url, mime_type } = value as Record<string, unknown>;
  if (typeof url !== "string" || mime_type !== image.content_type) return "";
  if (!url.startsWith(`${image.url}?`) || /[\s\\#]/.test(url)) return "";
  const query = new URLSearchParams(url.slice(image.url.length + 1));
  return query.get("authSig") ? url : "";
}

/** Resolve on demand; do not persist signed URLs or expose files via /local. */
export async function loadWarningImage(
  hass: MediaHass | undefined,
  image: WarningImage,
  signal: AbortSignal,
): Promise<Blob> {
  if (!hass?.callWS) throw new Error("Media resolver unavailable");
  const result = await hass.callWS({
    type: "media_source/resolve_media",
    media_content_id: `media-source://media_source/${image.url.slice("/media/".length)}`,
  });
  const url = resolvedMediaUrl(result, image);
  if (!url || signal.aborted) throw new Error("Media resolution failed");
  const response = await fetch(url, { signal, redirect: "error", cache: "no-store" });
  if (!response.ok || Number(response.headers.get("content-length")) > MAX_IMAGE_BYTES) {
    await response.body?.cancel();
    throw new Error("Media request failed");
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
      if (signal.aborted) throw new Error("Media request cancelled");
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
