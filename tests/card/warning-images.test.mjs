import assert from "node:assert/strict";
import { test } from "node:test";
import { cardView, normalizeCardConfig, GRAPHIC_OPTIONS } from "../../.build/card-model.js";
import { warningImages, resolvedMediaUrl, loadWarningImage } from "../../.build/warning-images.js";

const frame = (sequence, extra = {}) => ({
  sequence,
  url: `/media/local/bom_alerts_dev/frame${sequence}.png`,
  content_type: "image/png",
  ...extra,
});

test("canonical collections retain sequence gaps and optional metadata", () => {
  const images = [frame(3), frame(1, { title: "Title", alt_text: "Alt", caption: "Caption" })];
  assert.deepEqual(warningImages(images), [images[1], images[0]]);
  assert.deepEqual(warningImages([frame(2)]), [frame(2)]);
  assert.deepEqual(warningImages([frame(1, { caption: null, title: 1, alt_text: " " })]), [
    frame(1),
  ]);
  assert.deepEqual(warningImages(undefined), []);
  assert.deepEqual(warningImages({}), []);
});

test("malformed image entries cannot redirect requests or invalidate warning text", () => {
  const invalid = [
    null,
    [],
    frame(0),
    frame(-1),
    frame(1.5),
    frame("1"),
    frame(1, { content_type: "image/svg+xml" }),
    ...[
      "https://example.invalid/image.png",
      "//example.invalid/a.png",
      "/local/a.png",
      "/media/local/../a.png",
      "/media/local/%2e%2e/a.png",
      "/media/local/.secret.png",
      "/media/local/a.png?authSig=x",
      "/media/local/a.png#x",
      "/media/local/a\\b.png",
    ].map((url) => frame(1, { url })),
  ];
  assert.deepEqual(warningImages(invalid), []);
  const view = cardView({
    state: "1",
    attributes: {
      warnings: [
        {
          id: "TEST",
          title: "Test",
          images: [...invalid, frame(3), frame(3)],
          image_url: "/media/local/old.png",
        },
      ],
    },
  });
  assert.equal(view.status, "active");
  assert.deepEqual(view.warnings[0].images, [frame(3)]);
  assert.deepEqual(
    cardView({
      state: "1",
      attributes: { warnings: [{ id: "TEST", title: "Test", image_urls: [frame(1).url] }] },
    }).warnings[0].images,
    [],
  );
});

test("graphic configuration defaults, overrides and validation", () => {
  const config = normalizeCardConfig({});
  assert.equal(config.image_presentation, "auto");
  assert.equal(config.slideshow_interval, 5);
  assert.equal(config.slideshow, false);
  for (const [key] of GRAPHIC_OPTIONS) {
    assert.equal(config[key], key !== "slideshow");
    assert.equal(normalizeCardConfig({ [key]: !config[key] })[key], !config[key]);
    assert.throws(() => normalizeCardConfig({ [key]: "true" }));
  }
  for (const value of [0, 1, 61, 2.5, "5", NaN]) {
    assert.throws(() => normalizeCardConfig({ slideshow_interval: value }));
  }
  assert.throws(() => normalizeCardConfig({ image_presentation: "invalid" }));
  assert.equal(normalizeCardConfig({ slideshow_interval: 2 }).slideshow_interval, 2);
});

test("resolver accepts only a signed matching media path and MIME type", () => {
  const image = frame(1);
  const resolved = { url: `${image.url}?authSig=synthetic`, mime_type: "image/png" };
  assert.equal(resolvedMediaUrl(resolved, image), resolved.url);
  for (const url of [
    image.url,
    `${image.url}?authSig=`,
    `${image.url}?authSig=x#f`,
    `${image.url}2?authSig=x`,
    `https://example.invalid${resolved.url}`,
    "//example.invalid/image?authSig=x",
  ]) {
    assert.equal(resolvedMediaUrl({ ...resolved, url }, image), "");
  }
  assert.equal(resolvedMediaUrl({ ...resolved, mime_type: "text/html" }, image), "");
});

test("authenticated resolution and fetch handle success, error and cancellation", async (t) => {
  const image = frame(2);
  const signal = new AbortController().signal;
  const signed = `${image.url}?authSig=synthetic`;
  let response = new Response(new Blob(["synthetic bytes"], { type: "image/png" }));
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, signed);
    assert.equal(options.signal, signal);
    assert.equal(options.redirect, "error");
    return response;
  });
  const hass = {
    callWS: async (message) => {
      assert.deepEqual(message, {
        type: "media_source/resolve_media",
        media_content_id: "media-source://media_source/local/bom_alerts_dev/frame2.png",
      });
      return { url: signed, mime_type: "image/png" };
    },
  };
  assert.equal((await loadWarningImage(hass, image, signal)).type, "image/png");
  response = new Response("missing", { status: 404 });
  await assert.rejects(loadWarningImage(hass, image, signal));
  response = new Response("wrong MIME", { headers: { "content-type": "text/html" } });
  await assert.rejects(loadWarningImage(hass, image, signal));
  response = new Response("oversized", {
    headers: { "content-type": "image/png", "content-length": "10485761" },
  });
  await assert.rejects(loadWarningImage(hass, image, signal));
  const calls = fetchMock.mock.callCount();
  await assert.rejects(loadWarningImage(undefined, image, signal));
  await assert.rejects(loadWarningImage(hass, image, AbortSignal.abort()));
  await assert.rejects(
    loadWarningImage(
      { callWS: async () => ({ url: "https://example.invalid/a.png", mime_type: "image/png" }) },
      image,
      signal,
    ),
  );
  assert.equal(fetchMock.mock.callCount(), calls);
});

test("streaming size limit rejects oversized media without a content-length header", async (t) => {
  const image = frame(1);
  const signal = new AbortController().signal;
  let cancelled = false;
  const response = new Response(
    new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array(6 * 1024 * 1024));
      },
      cancel() {
        cancelled = true;
      },
    }),
    { headers: { "content-type": "image/png" } },
  );
  t.mock.method(globalThis, "fetch", async () => response);
  const hass = {
    callWS: async () => ({ url: `${image.url}?authSig=synthetic`, mime_type: image.content_type }),
  };
  await assert.rejects(loadWarningImage(hass, image, signal), /size limit/);
  assert.equal(cancelled, true);
});
