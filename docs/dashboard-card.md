# v0.6 — BOM Alerts Card

The card supports compact, summary and detailed presentation, with optional warning graphics and a graphical editor. It consumes the existing warning sensor. Graphics are fetched only from authenticated Home Assistant local media; no new integration, helpers or notification automation changes are required. It works with the original warning sensor and the synthetic development sensor. All examples and test data are synthetic.

## Build and validate

From the repository root (Bash):

```bash
npm ci
npm run format
npm run check
npm run test:coverage
source .local/venv/bin/activate
python -B -m unittest discover -s tests/blueprints -v
```

`npm run check` now includes `npm run build:card`. To rebuild only the browser modules:

```bash
npm run build:card
```

The build emits one self-contained ES module, `dist/bom-alerts-card.js`, using the existing TypeScript compiler and a private synchronous module wrapper. No new dependencies. `npm run test:bundle` checks the actual output. The console reports a content-derived build ID; identical build output before insertion of the ID produces the same ID. GitHub Actions uploads the file as a downloadable `bom-alerts-card-<commit SHA>` artifact after the foundation checks pass. The separate blueprint checks must also pass before merging.

## Install in Home Assistant for development

1. Download the workflow artifact (GitHub repository → Actions → Foundation checks → successful run → Artifacts), or run `npm run build:card` and download `dist/bom-alerts-card.js` directly from Codespaces Explorer.
2. Extract the artifact ZIP if needed; copy **only** `bom-alerts-card.js` to `/config/www/community/bom-alerts-card/`. For Container, use the host-mounted configuration directory. Keep a backup of the previous runtime outside the served directory.
3. If `www` is newly created, restart Home Assistant. Enable Advanced Mode in your user profile if the Resources menu is unavailable.
4. Edit the existing dashboard resource to `/local/community/bom-alerts-card/bom-alerts-card.js?v=<commit-or-build-id>` as a JavaScript Module; replace the placeholder with the actual commit or build ID. Do not add a second resource. Hard-refresh the browser and check the console for the matching build ID. No sibling module cache invalidation is necessary. To roll back, restore the previous runtime (all four files if rolling back to the original v0.5 multi-module build), update the URL to a new cache key, and refresh.
5. Edit your dashboard and add a card. Search for **BOM Alerts Card** under the custom cards. The visual editor supplies a warning sensor dropdown, presentation selector, title and optional dashboard or popup link. Detailed mode exposes four additional content controls; Summary and Detailed expose warning graphics controls. Select the desired sensor; no card YAML is needed.

For the development harness select `sensor.bom_alerts_dev_warnings`. For your live dashboard select the appropriate existing BOM sensor, for example `sensor.upper_coomera_warnings_warnings`. Keep the production notification automation separate from the DEV automation. The card is read-only and requires neither automation to be enabled.

## Configuration

| GUI setting | Default | Behaviour |
|---|---|---|
| Warning sensor | Select explicitly if more than one candidate | Sensors with a warnings array or a warning-related ID; the selected entity stays selectable if unavailable. |
| Presentation | Compact | Compact displays full warning titles and count; Summary also displays the first available summary, weather situation or details and valid issue times. Detailed shows independent bulletin fields, available metadata, safety advice, expandable details and safe links. |
| Show summary | On | Detailed only: display the original summary, without borrowing other sections. |
| Show warning details | On | Detailed only: show the expandable warning details. |
| Show safety advice | On | Detailed only: display a separate highlighted safety panel. |
| Show timing and validity | On | Detailed only: show issued, expiry, validity and next update when available. Warning number is independent. |
| Show warning graphics | On | Summary and Detailed only; Compact never requests images. |
| Image presentation | Automatic | Primary image in Summary, carousel in Detailed; override either with Primary or Carousel. |
| Automatic slideshow | Off | Carousel only, with at least two available images. Starts paused when the browser requests reduced motion. |
| Slideshow interval | 5 seconds | Integer from 2–60 seconds; starts after the displayed image has loaded. |
| Show image captions | On | Shows supplied title and caption (duplicate text only once). |
| Allow full-size viewing | On | Tap/click the image to open an enlarged, fit-to-screen dialog. Close or press Escape. |
| Show previous/next buttons | On | Hide the arrow buttons if desired; keyboard arrows and horizontal swipes still work. Slideshow pause/play remains available when enabled. |
| Card title | BOM Warnings | Override with a location-specific heading if desired. |
| Dashboard or popup link | Blank | Shows an optional View warnings link to a local dashboard or hash fragment. |

The card shows `No active warnings` only for a valid zero-count warning list. Missing entities, inconsistent counts, duplicate or invalid warning identities, and unavailable states show `Warning data unavailable`, not a false all-clear. Missing enrichment is not an error. Timestamps are formatted in the browser's local time zone; the warning lifecycle remains controlled by the source sensor, not expiry-time guesses.

Examples (the GUI is preferred):

```yaml
type: custom:bom-alerts-card
entity: sensor.bom_alerts_dev_warnings
mode: summary
title: Development Warnings
navigation_path: /bom-alerts-dev/warnings
```

Detailed-mode example:

```yaml
type: custom:bom-alerts-card
entity: sensor.bom_alerts_dev_warnings
mode: detailed
title: Development Warning Details
show_summary: true
show_details: true
show_safety_advice: true
show_timestamps: true
```

All four detailed-content switches default to true and do not alter compact or summary text rendering. Weather situation is displayed independently. Empty or malformed optional sections are omitted; the title and valid timing remain useful when enrichment is absent. Details start expanded; each warning can be collapsed independently and its expansion is retained through same-ID sensor updates. Expansion is reset after removal/unavailability or card reconfiguration. Safety advice remains outside the collapsible panel and is visible by default. Warning URL and reference links are optional; only absolute credential-free HTTPS links are rendered, duplicate destinations are omitted, and links open a separate browsing context. Text is inserted as text, not HTML. Links are not fetched or validated for availability by the card. Fixed synthetic timestamps do not affect active state.

A compact instance on the main weather dashboard can use `navigation_path: '#warnings'` to open an existing Bubble Card popup with that hash. Add another instance to the popup in detailed mode. The card has no dependency on Bubble Card. Hash navigation uses a native link; a dashboard path uses ordinary browser navigation, potentially a full page reload. Verify navigation in the target Home Assistant frontend and Companion App. The card does not create a popup or dashboard automatically.

## Warning graphics and media access

The card reads only the canonical `images` collection, each item with required `sequence`, `url` and `content_type`, and optional `title`, `alt_text`, `caption`. Sequence is the one-based source position, not a forecast date. Valid items are ordered by sequence; gaps remain intact. Duplicate positions retain the first valid item. Invalid entries are ignored independently of warning text. `image_url` and `image_urls` are not consumed. PNG, JPEG and GIF match the existing upstream POC/cache and notification MIME allowlist. Paths must use the safe local media form `/media/<configured-id>/<path>/<file>` (ASCII letters, digits, underscores, hyphens, periods within path segments; no hidden/traversal segments, external URLs, query strings or encoded paths).

The card resolves the media path on demand using Home Assistant's authenticated `media_source/resolve_media` WebSocket command, as used by its native picture card ([frontend source](https://github.com/home-assistant/frontend/blob/dev/src/data/media_source.ts)). It accepts only the signed matching relative path and expected MIME type, rejects redirects, and downloads the current frame to a temporary object URL. The dialog reuses that object URL; signed URLs are not persisted or copied into the sensor/configuration. No access tokens or unauthenticated `/local/` image copies are needed. HTTP errors, invalid MIME, decode failures, unavailable media resolution, oversized responses (10 MiB client guard; the upstream cache is expected to enforce its own limits), and 15-second frame timeouts fail independently of warning text. The next usable frame is tried; when all fail a message and Retry graphics control remain. Retry is also offered for partial failures. The guard checks Content-Length when present and blob size after download, not a streaming download limit.

One image is static. Carousel controls show the current position among available frames and the original source number. Navigation wraps; selecting a different frame or opening the enlarged image pauses automatic progression until Play slideshow is selected. Automatic progression pauses when the document is hidden. Each warning owns its own gallery. Same-warning text updates retain the selected frame, do not fetch unchanged graphics again, and preserve play/pause state. A changed image collection revalidates frames, preserves the selected sequence where possible, and reloads the image if needed. Primary mode always selects the first available frame. Removed warnings, unavailable sensor states, disabled graphics, card reconfiguration and disconnection stop timers, abort requests and revoke temporary URLs. No cross-card or persistent cache is introduced; carousel rotation resolves each displayed image afresh. Multi-image carousels reserve a responsive 4:3 viewport (maximum 440 px high) and enough space for the tallest caption, so loading and changing image proportions do not shift the dashboard. Images are fitted without cropping; single-image and primary-image modes retain their original sizing.

Example (GUI preferred):

```yaml
type: custom:bom-alerts-card
entity: sensor.bom_alerts_dev_warnings
mode: detailed
show_images: true
image_presentation: carousel
slideshow: true
slideshow_interval: 5
show_image_captions: true
allow_full_size: true
show_image_controls: true
```

## Smoke testing

Use the existing development scenario dropdown (`input_select.bom_alerts_dev_scenario`). For realistic multiline content, replace the existing `/config/packages/bom_alerts_dev.yaml` with the updated `dev/warning-harness/bom_alerts_dev.yaml`, validate HA configuration and restart HA to load the package. The entity ID, dropdown options, image assets and DEV blueprint do not change. Disable only the DEV notification automation while testing the display. Select Clear warnings and then New flood warning after restart to refresh the snapshot. The `example.invalid` links are deliberate placeholders; test link presence and destination, not successful navigation to a live site.

| Scenario | Expected card display |
|---|---|
| Clear warnings | 0; No active warnings |
| New flood warning | 1; title, paragraph-length summary, weather situation, details, safety advice, metadata and three placeholder links in Detailed |
| Update flood warning | 1; revised text, issue time and warning number 7; collapse retained |
| Repeat unchanged flood | 1; unchanged content |
| Add heatwave warning | 2; independent detailed sections; heatwave has no warning number |
| Heatwave with graphics | 2; three ordered heatwave frames in Detailed; first frame in Summary |
| Single heatwave graphic | 2; static heatwave graphic; no carousel controls |
| First graphic missing | 2; source position 2 is first available |
| Middle graphic missing | 2; positions 1 and 3 remain; do not renumber |
| Heatwave hashed graphic → Heatwave changed graphic | 2; same sequence, changed URL loads the replacement |
| Resolve flood - keep heatwave | 1; heatwave only |
| Partial enrichment | Basic title and valid issue/expiry remain usable; no empty enrichment panels |
| Severe thunderstorm | Independent text and safety sections; no validity, number or reference links |
| Renew flood unchanged | 1; warning number 8, issue time and next update change even when notifications are suppressed |
| Change flood safety advice | 1; safety text changes without requiring a count or issue time change |
| Sensor unavailable | Warning data unavailable; no all-clear count |
| Restore flood and heatwave | 2; active warnings restored |
| Clear warnings | 0; No active warnings |

Install the existing five synthetic PNG assets into HA's configured local media directory (see [development harness](../dev/warning-harness/README.md)). Use the Media browser first to verify the files. Do not install these images into `www/community/`. Test optional slideshow (2 seconds for a quick test), pause, play, manual navigation, swipe, keyboard arrows, enlargement, captions, hidden controls, missing positions and clear/unavailable cleanup. With the DEV notification automation disabled, a temporary rename of one synthetic image in the media directory can exercise an actual HTTP failure; restore the file immediately and select Retry graphics. Do not rename production BOM assets. Never share signed media URLs or unredacted browser network logs. Multiple independent galleries and transport failure are also covered by the standalone synthetic browser tests.

Check all three modes, each content switch, saved settings, independent expansion and safe links, the GUI preview and saved config, mobile narrow widths, light/dark themes, Sections resizing, Masonry, native dashboard navigation and an existing Bubble Card popup. The grid sizing method leaves row height unconstrained. Actual HA layout, native editor, theme and popup compatibility remain runtime acceptance criteria.

## Standalone browser smoke tests

After building, from the repository root run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/tests/card/browser-smoke.html`. The page reports 38 checks using the existing synthetic JSON fixtures and actual compiled custom elements. Also open `http://127.0.0.1:8000/tests/card/graphics-smoke.html` for 36 graphics checks using real synthetic PNGs and a mocked Home Assistant media resolver/transport. Neither page is a full Home Assistant frontend; they are optional/manual and not currently part of the GitHub Actions pipeline. The Node tests in `tests/card/` and bundle registration test run automatically in the foundation CI.

## Scope and remaining work

- v0.4–v0.6: compact, summary and detailed modes, read-only text, GUI editor, local navigation, expandable details, safety advice, authenticated graphics and optional slideshow. Legacy image URL aliases are not consumed.
- v0.7 river-height table, v0.8 broader dashboard layout compatibility. Badge mode, global card visibility, notification actions and HACS packaging are deferred.
- The single-file build uses TypeScript without new npm dependencies. HACS release packaging will be addressed separately.
- Native Home Assistant execution, real theme styling and mobile navigation must be verified; browser smoke tests alone do not establish these. ESLint and Prettier require the normal local dependency installation.
- The production implementation plan v2 remains unavailable; the reviewed original plan and image schema amendment v2 define the provisional enrichment contract. Do not commit restricted live BOM bulletin content.

References: [HA custom card API](https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/), [HACS dashboard publishing](https://www.hacs.xyz/docs/publish/plugin/), `ha-bom-warnings-companion-project-plan.md`, `bom-warning-image-schema-amendment-v2.md`.
