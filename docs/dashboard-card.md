# BOM Alerts Card

This card reads the warnings sensor created by [bremor/bureau_of_meteorology](https://github.com/bremor/bureau_of_meteorology). It does not fetch warning lists, enrich bulletins, store graphics or change the integration configuration. See [How the companion interacts with the integration](integration-compatibility.md) for the data ownership, caching and notification differences.

The card supports badge, compact, summary and detailed presentation, with optional warning graphics and a graphical editor. It consumes the existing warning sensor. Graphics accept the integration's online BoM product URL plus an optional authenticated Home Assistant cached media URL; the cached source is preferred by default. No new integration, helpers or notification automation changes are required. It works with the original warning sensor and the synthetic development sensor. All examples and test data are synthetic.

For normal installation, use the [HACS installation and upgrade guide](installation.md). The following build and manual deployment steps are for development only.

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
5. Edit your dashboard and add a card. Search for **BOM Alerts Card** under the custom cards. The visual editor groups data source, presentation and title first, then appearance and visibility, interaction, detailed content and graphics. Summary and Detailed expose independent warning date and graphics controls; Detailed also exposes content controls. Select the desired sensor; no card YAML is needed.

For the development harness select `sensor.bom_alerts_dev_warnings`. For your live dashboard select the appropriate existing BOM sensor, for example `sensor.upper_coomera_warnings_warnings`. Keep the production notification automation separate from the DEV automation. The card is read-only and requires neither automation to be enabled.

## Configuration

| GUI setting | Default | Behaviour |
|---|---|---|
| Warning sensor | Select explicitly if more than one candidate | Sensors with a warnings array or a warning-related ID; the selected entity stays selectable if unavailable. |
| Presentation | Compact | Badge displays an icon and count (or status text); Compact displays full warning titles and count; Summary also displays the first available summary, weather situation or details and optional issue/expiry dates. Detailed shows independent bulletin fields, available metadata, safety advice, expandable details and safe links. |
| Show warning count | On | Hide the numeric count; active Badge mode then displays Active warnings. |
| Hide when no warnings are active | Off | Hide when a validated warning list contains no active warnings, including cancellation-only lists; unavailable data and editor previews remain visible. |
| Show warning type icons | On | Prefer a valid `warning.icon` supplied by the integration. Use the card's own visual type fallback only when absent/invalid; mixed types may show a generic header icon. |
| Active warning icon (optional) | Automatic | Overrides active header icon only; enter an MDI name, e.g. `mdi:bell`. |
| Active warning accent (optional) | Theme warning colour | Six-digit hex colour, e.g. `#b7791f`; affects active icons and safety panel accent, not status text. |
| Header tap action | None | Navigate to the configured local path/hash, open sensor more-info, or retain a noninteractive header. |
| Show summary | On | Detailed only: display the original summary, without borrowing other sections. |
| Show warning details | On | Detailed only: show the expandable warning details. |
| Show safety advice | On | Detailed only: display a separate highlighted safety panel. |
| Show issue date and time | On | Summary and Detailed: display the valid issue timestamp independently. |
| Show expiry date and time | Off in Summary; on in Detailed | Display the valid expiry timestamp independently. |
| Show validity and next update | On | Detailed only: display validity and next update when available. Warning number is independent. |
| Make safety advice collapsible (initially collapsed) | Off | Detailed only: retain the highlighted safety panel and use an initially collapsed disclosure. |
| Show river-height observations | On | Detailed only: display available structured gauge observations. |
| Show warning graphics | On | Summary and Detailed only; Compact never requests images. |
| Prefer cached images | On | Use the integration's `local_url` first when provided; if it fails, try the BoM product `url`. Turn off to try the product first and fall back to HA media. |
| Image presentation | Automatic | Primary image in Summary, carousel in Detailed; override either with Primary or Carousel. |
| Automatic slideshow | Off | Carousel only, with at least two available images. Starts paused when the browser requests reduced motion. |
| Slideshow interval | 5 seconds | Integer from 2–60 seconds; starts after the displayed image has loaded. |
| Show image captions | On | Shows supplied title and caption (duplicate text only once). |
| Allow full-size viewing | On | Tap/click the image to open an enlarged, fit-to-screen dialog. Close or press Escape. |
| Show previous/next buttons | On | Hide the arrow buttons if desired; keyboard arrows and horizontal swipes still work. Slideshow pause/play remains available when enabled. |
| Card title | BOM Warnings | Override with a location-specific heading if desired. |
| Dashboard or popup link | Blank | With Navigate, the header is the link; other actions retain a separate View warnings link. |

The card shows `No active warnings` only for a validated list with no active warnings after cancellation filtering. The raw sensor count must still match the original list. Explicit cancellation issue types, cancelled warning phases and exclusively `CAN` severity arrays are excluded, except that any mixed cancellation severity array retains the warning even if the issue type says `Cancel`: mixed severities may describe active and cancelled areas in the same bulletin. Final flood warnings remain active unless explicitly cancelled. Missing entities, inconsistent counts, duplicate or invalid warning identities, and unavailable states show `Warning data unavailable`, not a false all-clear. Missing enrichment is not an error. Timestamps are formatted in the browser's local time zone; the warning lifecycle remains controlled by the source sensor, not expiry-time guesses.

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
show_issue_time: true
show_expiry_time: true
show_validity: true
collapse_safety_advice: true
show_river_heights: true
```

The existing detailed content visibility switches default to true. The two date switches also work in Summary; they are independent of each other and of validity. Existing YAML using `show_timestamps` still controls the default Detailed date and validity visibility, unless the corresponding new option is explicitly configured. Summary retains its original issued-only default. Weather situation is displayed independently. Empty or malformed optional sections are omitted; the title and valid timing remain useful when enrichment is absent. Details start expanded; each warning can be collapsed independently and its expansion is retained through same-ID sensor updates. Expansion is reset after removal/unavailability or card reconfiguration. Safety advice remains separate from warning details and is visible by default. Enable `collapse_safety_advice` to start with a collapsed safety panel retaining its accent border; it can be expanded independently per warning and retains its state on same-ID updates. `show_safety_advice: false` hides it entirely. Warning URL and reference links are optional; only absolute credential-free HTTPS links are rendered, duplicate destinations are omitted, and links open a separate browsing context. Text is inserted as text, not HTML. Links are not fetched or validated for availability by the card. Fixed synthetic timestamps do not affect active state.

A compact instance on the main weather dashboard can use `navigation_path: '#warnings'` to open an existing Bubble Card popup with that hash. Add another instance to the popup in detailed mode. The card has no dependency on Bubble Card. Hash navigation uses a native link; a dashboard path uses ordinary browser navigation, potentially a full page reload. Verify navigation in the target Home Assistant frontend and Companion App. The card does not create a popup or dashboard automatically.

## Badge, appearance and layout

Badge is a compact presentation of the existing custom card, not a separate native dashboard badge. Add it in a dashboard section like any other card. Its default Sections width is four grid columns (minimum three); other modes retain the existing full-width default. Row height is left unconstrained so unavailable text and long warnings can wrap. The icon and count are shown instead of warning articles, tables and galleries, and Badge mode does not initiate graphic downloads. A clear badge displays an explicit clear message; unavailable data is never represented by a zero count. The title remains available to assistive technology.

Example for a weather overview opening an existing Bubble Card popup:

```yaml
type: custom:bom-alerts-card
entity: sensor.bom_alerts_dev_warnings
mode: badge
title: Weather warnings
show_warning_count: true
hide_when_clear: true
tap_action: navigate
navigation_path: '#warnings'
```

The visibility switch defaults to off. It uses the Home Assistant card wrapper's `hidden`, `connectedWhileHidden`, `preview` (legacy `editMode`) and `card-visibility-changed` interface ([frontend source](https://github.com/home-assistant/frontend/blob/dev/src/panels/lovelace/cards/hui-card.ts)). The card remains connected to receive sensor updates while hidden and is visible in edit preview. Only a consistent zero-count empty list is hidden; missing/malformed data and unavailable states remain visible. Third-party layout wrappers and older frontends may leave an empty slot or not forward preview/state updates; verify on the target frontend and turn off the option if necessary. No native visibility condition or dashboard configuration is rewritten.

Header navigation uses the same validated local path/hash as the existing footer link. More-info emits the standard `hass-more-info` event for the configured sensor. If navigation is selected but no path exists, the header remains noninteractive. The header is the only added tap target so details, external links, river table scrolling and gallery controls remain independent. Native links/buttons support keyboard activation. No service calls or arbitrary scripts are exposed through the card. Existing configurations retain their footer link and visible clear state until explicitly changed.

Warning icons use the integration-supplied safe `mdi:` `icon` when available; otherwise they derive from the warning `type`, with the generic alert icon as fallback. Clear and unavailable use distinct icons. The source warning group is not a severity classification, so no severity ranking or inferred warning urgency is added. The bulletin's actual titles and safety advice remain authoritative. The accent is a visual preference, not a severity level. Use a colour with sufficient contrast against the active theme.

### Layout acceptance matrix

Test the same DEV sensor in all four card modes. Test native Sections at 3, 4, 6 and 12 columns as appropriate, plus Masonry, panel, horizontal/vertical stacks, grid cards and the existing Bubble Card popup. Check narrow phone, desktop, light/dark themes and mobile app. Verify warning title wrapping, scrollable river table and stable carousel viewport. Test the following transitions with hide-when-clear enabled: Clear warnings → New flood warning → Clear warnings → Sensor unavailable → Restore flood and heatwave → Clear warnings. Check that the card and its reserved grid space disappear in normal dashboard view, return on active/unavailable, and stay editable in preview. Test header navigate with both dashboard path and popup hash, more-info with the selected sensor, and independent gallery/details interactions. Check saved editor settings after reload. Coexistence with Mushroom/card-mod/custom layout cards is a runtime check, not an offline guarantee.

## Flood observations

Detailed mode displays a River heights table per warning when valid `river_heights` rows are present. The **Show river-height observations** switch defaults to on; Compact and Summary do not display tables. The existing canonical contract requires a nonempty location, finite numeric height and explicit unit. Negative and zero heights are valid; the card does not convert or round values. Source order and repeated gauge names are preserved. Optional tendency and observation time are displayed as supplied, except recognised rising, falling and steady tendencies have an additional directional indicator. Missing optional values display an em dash (accessible label: Not provided); malformed rows are skipped individually and empty tables are omitted. Observation time is source text, not converted into a browser-local timestamp. The table scrolls within the card at very narrow widths, rather than overflowing the dashboard.

For native runtime testing with the unchanged v0.5 DEV package, select New flood warning (4.85 m and -0.15 m), then Update flood warning (5.15 m and -0.15 m). Repeat unchanged flood, Add heatwave warning, Resolve flood - keep heatwave, Partial enrichment, Sensor unavailable, Restore flood and heatwave, and Clear warnings. Verify table visibility, updates, independent warning content, missing fields and narrow-screen scrolling. Disable and re-enable the table via the editor and compare Compact and Summary modes. Falling, steady, zero heights, invalid rows and multiple independent tables are additionally covered by synthetic automated tests.

## Warning graphics and media access

The card reads only the canonical `images` collection, each item with required `sequence`, `url` and `content_type`, and optional `local_url`, `cache_status`, `title`, `alt_text`, `caption`. Sequence is the one-based source position, not a forecast date. Valid items are ordered by sequence; gaps remain intact. Duplicate positions retain the first valid item. Invalid entries are ignored independently of warning text. `image_url` and `image_urls` are not consumed. The card accepts declared PNG, JPEG and GIF media where otherwise valid; the supplied upstream image cache currently stores verified PNG graphics. `url` accepts the supplied integration's fixed BoM product form `https://api.bom.gov.au/apikey/v1/products/IDQ21047` (illustrative ID only) or the older local media form `/media/<configured-id>/<path>/<file>`; `local_url` accepts only the local media form. All other hosts, query strings, encoded/traversal paths, and unsupported media paths are rejected. The `cache_status` hint never bypasses validation or guarantees that a file is readable.

A media URL such as `/media/media/bureau_of_meteorology/...png` is valid when Home Assistant has `media_dirs: {media: /mnt/metadata}`: the second `media` is the configured media identifier. Do not copy or relocate integration-owned cache files to `/config/www`. The card does not require the media directory key to be `local`. See the [integration compatibility guide](integration-compatibility.md#graphics-source-url-cache-and-media-identifier).

For the cached source, the card resolves the media path on demand using Home Assistant's authenticated `media_source/resolve_media` WebSocket command, as used by its native picture card ([frontend source](https://github.com/home-assistant/frontend/blob/dev/src/data/media_source.ts)). It accepts only the signed matching relative path and expected MIME type, rejects redirects, and downloads the current frame to a temporary object URL. The dialog reuses that object URL; signed URLs are not persisted or copied into the sensor/configuration. No access tokens or unauthenticated `/local/` image copies are needed. Online products are requested directly from the fixed BoM API host with CORS, no credentials and redirects disabled. They can fail because of BoM access policy or browser CORS; if a local copy exists the card falls back to it. Likewise a missing or inaccessible local media file falls back to the online source when safe. No HA token is sent to BoM. HTTP errors, invalid MIME, decode failures, unavailable media resolution, oversized responses (10 MiB client guard; the upstream cache is expected to enforce its own limits), and 15-second frame timeouts fail independently of warning text. A MIME-valid image that fails browser decoding also triggers fallback to the alternative source. The next usable frame is tried; when all fail a message and Retry graphics control remain. Retry is also offered for partial failures. The guard checks Content-Length when present and blob size after download, not a streaming download limit.

One image is static. Carousel controls show the current position among available frames and the original source number. Navigation wraps; selecting a different frame or opening the enlarged image pauses automatic progression until Play slideshow is selected. Automatic progression pauses when the document is hidden. Each warning owns its own gallery. Same-warning text updates retain the selected frame, do not fetch unchanged graphics again, and preserve play/pause state. A changed image collection or cached-source preference revalidates frames, preserves the selected sequence where possible, and reloads the image if needed. Primary mode always selects the first available frame. Removed warnings, unavailable sensor states, disabled graphics, card reconfiguration and disconnection stop timers, abort requests and revoke temporary URLs. No cross-card or persistent cache is introduced; carousel rotation resolves each displayed image afresh. Multi-image carousels reserve a responsive 4:3 viewport (maximum 440 px high) and enough space for the tallest caption, so loading and changing image proportions do not shift the dashboard. Images are fitted without cropping; single-image and primary-image modes retain their original sizing.

Example (GUI preferred):

```yaml
type: custom:bom-alerts-card
entity: sensor.bom_alerts_dev_warnings
mode: detailed
show_images: true
prefer_cached_images: true
image_presentation: carousel
slideshow: true
slideshow_interval: 5
show_image_captions: true
allow_full_size: true
show_image_controls: true
```

## Smoke testing

Use the existing development scenario dropdown (`input_select.bom_alerts_dev_scenario`). For realistic multiline content, replace the existing `/config/packages/bom_alerts_dev.yaml` with the updated `dev/warning-harness/bom_alerts_dev.yaml`, validate HA configuration and restart HA to load the package. The entity ID, image assets and DEV blueprint do not change; three dropdown scenarios and corresponding dashboard buttons are added. Disable only the DEV notification automation while testing the display. Select Clear warnings and then New flood warning after restart to refresh the snapshot. The development package also includes `Dual-source graphics (cached)` and `Dual-source graphics (missing cache)` using two different local synthetic files as stand-ins for primary/cached sources; neither makes a BoM API request. Current-schema remote BoM product URLs are exercised in mocked browser/Node tests instead. Switch **Prefer cached images** to confirm a visible change of frame; the missing-cache scenario verifies fallback. The `example.invalid` links are deliberate placeholders; test link presence and destination, not successful navigation to a live site.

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

Check all four modes, each content switch, saved settings, independent expansion and safe links, the GUI preview and saved config, mobile narrow widths, light/dark themes, Sections resizing, Masonry, native dashboard navigation and an existing Bubble Card popup. The grid sizing method leaves row height unconstrained. Actual HA layout, native editor, theme and popup compatibility remain runtime acceptance criteria.

## Standalone browser smoke tests

After building, from the repository root run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/tests/card/browser-smoke.html`. The page reports 104 checks using the existing synthetic JSON fixtures and actual compiled custom elements. Also open `http://127.0.0.1:8000/tests/card/graphics-smoke.html` for 50 graphics checks using real synthetic PNGs and a mocked Home Assistant media resolver/transport. Neither page is a full Home Assistant frontend; they are optional/manual and not currently part of the GitHub Actions pipeline. The Node tests in `tests/card/` and bundle registration test run automatically in the foundation CI.

## Scope and remaining work

- v0.4–v0.6: compact, summary and detailed modes, read-only text, GUI editor, local navigation, expandable details, safety advice, authenticated graphics and optional slideshow. Legacy image URL aliases are not consumed.
- Current integration compatibility: BoM product URLs, optional cached local URLs with selectable source precedence and fallback, source-supplied icons, string reference links, and mixed-area cancellation handling. Development scenarios, unit and browser checks are updated.
- v0.7: structured river-height tables in Detailed mode. v0.8: Badge mode, type icons, appearance and visibility controls, header actions and editor organisation. Native/custom layout acceptance remains pending. Notification action selection and HACS packaging are deferred.
- The single-file build uses TypeScript without new npm dependencies. HACS release packaging will be addressed separately.
- Native Home Assistant execution, real theme styling and mobile navigation must be verified; browser smoke tests alone do not establish these. ESLint and Prettier require the normal local dependency installation.
- The production implementation plan v2 remains unavailable; the reviewed original plan and image schema amendment v2 define the provisional enrichment contract. Do not commit restricted live BOM bulletin content.

References: [HA custom card API](https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/), [HACS dashboard publishing](https://www.hacs.xyz/docs/publish/plugin/), `ha-bom-warnings-companion-project-plan.md`, `bom-warning-image-schema-amendment-v2.md`.

## Named-place include/exclude filters (v1.2.0-beta.2)

The visual editor has a **Named-location filtering** section in **all presentation modes**, with
**Include locations** and **Exclude locations** text areas (one place per line). The YAML form
uses string arrays. Both lists default to empty, retaining the previous all-warning display.

```yaml
type: custom:bom-alerts-card
entity: sensor.bom_alerts_dev_warnings
mode: detailed
include_locations:
  - Noosa Heads
  - Maroochydore
exclude_locations:
  - Gympie
```

The card reads the integration's *unchanged* `attributes.warnings` array, validates its
count/identities, and filters only the displayed warnings. A matched place on the exclusion
list removes the **entire bulletin**, including if it also mentions an included place.
A location is matched as a case-insensitive complete word or phrase, with punctuation and
whitespace treated as separators. Only `title`, `sub_title`, `area_summary` (string or list),
`summary`, `details`, and `river_heights[].location` are searched. `safety_advice` and
`weather_situation` are not considered location scope. A broad district warning that does
not explicitly mention a requested town will not match it. **This is not polygon/geocode
containment and is not reliable as the sole source of emergency warning awareness.**

When a valid nonempty sensor contains no selected warnings, the card shows
**No warnings matching the configured locations** (or hides if *Hide when clear* is on).
Unavailable/malformed sensor responses are never converted to a false all-clear. The sensor
itself, the BoM integration and unrelated cards are not changed. Configure independent
location lists per card.

Test with the development scenario selector: **Location filter - mixed places**, then
**Location filter - exclusion change** and **Location filter - generic district**. Compare
`include_locations: [Noosa Heads]` with `exclude_locations: [Gympie]`, and then clear both
lists. The development scenario names are synthetic; they do not provide a locality registry.
