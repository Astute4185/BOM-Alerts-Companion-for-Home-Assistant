# v0.5 — BOM Alerts Card

The card supports compact, summary and detailed presentation with a graphical editor. It consumes the existing warning sensor; no new integration, network requests, helpers, or notification automation changes are required. It works with the original warning sensor and the synthetic development sensor. All examples and test data are synthetic.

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

The build uses the existing TypeScript compiler and outputs four ES modules under `dist/`: `bom-alerts-card.js`, `card-model.js`, `editor.js`, and `warning-state.js`. No new npm dependencies or lockfile dependency changes are required. The build configuration and dependency versions are unchanged in v0.5.

## Install in Home Assistant for development

1. Create a directory `www/community/bom-alerts-card-v05/` inside the Home Assistant configuration directory. For Container, this means the host folder mounted at `/config/www/community/bom-alerts-card-v05`.
2. Copy **all four** compiled `.js` files from `dist/` into that directory. Do not copy the TypeScript sources. The modules import one another and must remain together. Alternatively, extract the separately supplied runtime ZIP into the new `bom-alerts-card-v05` directory (the ZIP contains four files at its root).
3. If `www` is newly created, restart Home Assistant. Enable Advanced Mode in your user profile if the Resources menu is unavailable.
4. In **Settings → Dashboards → Resources**, edit the existing card resource (or add it if not installed) to `/local/community/bom-alerts-card-v05/bom-alerts-card.js?v=0.5.0` as a **JavaScript Module**. Refresh the browser/app. Use a fresh versioned folder for subsequent builds to avoid stale imported modules. Do not register both versions: they use the same custom element names. Keep the previous folder for rollback. A version query alone on the main file does not invalidate its imported sibling modules.
5. Edit your dashboard and add a card. Search for **BOM Alerts Card** under the custom cards. The visual editor supplies a warning sensor dropdown, presentation selector, title and optional dashboard or popup link. Detailed mode exposes four additional content controls. Select the desired sensor; no card YAML is needed.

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

All four switches default to true and do not alter compact or summary rendering. Weather situation is displayed independently. Empty or malformed optional sections are omitted; the title and valid timing remain useful when enrichment is absent. Details start expanded; each warning can be collapsed independently and its expansion is retained through same-ID sensor updates. Expansion is reset after removal/unavailability or card reconfiguration. Safety advice remains outside the collapsible panel and is visible by default. Warning URL and reference links are optional; only absolute credential-free HTTPS links are rendered, duplicate destinations are omitted, and links open a separate browsing context. Text is inserted as text, not HTML. Links are not fetched or validated for availability by the card. Fixed synthetic timestamps do not affect active state.

A compact instance on the main weather dashboard can use `navigation_path: '#warnings'` to open an existing Bubble Card popup with that hash. Add another instance to the popup in detailed mode. The card has no dependency on Bubble Card. Hash navigation uses a native link; a dashboard path uses ordinary browser navigation, potentially a full page reload. Verify navigation in the target Home Assistant frontend and Companion App. The card does not create a popup or dashboard automatically.

## Smoke testing

Use the existing development scenario dropdown (`input_select.bom_alerts_dev_scenario`). For realistic multiline content, replace the existing `/config/packages/bom_alerts_dev.yaml` with the updated `dev/warning-harness/bom_alerts_dev.yaml`, validate HA configuration and restart HA to load the package. The entity ID, dropdown options, image assets and DEV blueprint do not change. Disable only the DEV notification automation while testing the display. Select Clear warnings and then New flood warning after restart to refresh the snapshot. The `example.invalid` links are deliberate placeholders; test link presence and destination, not successful navigation to a live site.

| Scenario | Expected card display |
|---|---|
| Clear warnings | 0; No active warnings |
| New flood warning | 1; title, paragraph-length summary, weather situation, details, safety advice, metadata and three placeholder links in Detailed |
| Update flood warning | 1; revised text, issue time and warning number 7; collapse retained |
| Repeat unchanged flood | 1; unchanged content |
| Add heatwave warning | 2; independent detailed sections; heatwave has no warning number |
| Heatwave with graphics | 2; same text presentation (images are deferred) |
| Resolve flood - keep heatwave | 1; heatwave only |
| Partial enrichment | Basic title and valid issue/expiry remain usable; no empty enrichment panels |
| Severe thunderstorm | Independent text and safety sections; no validity, number or reference links |
| Renew flood unchanged | 1; warning number 8, issue time and next update change even when notifications are suppressed |
| Change flood safety advice | 1; safety text changes without requiring a count or issue time change |
| Sensor unavailable | Warning data unavailable; no all-clear count |
| Restore flood and heatwave | 2; active warnings restored |
| Clear warnings | 0; No active warnings |

Check all three modes, each content switch, saved settings, independent expansion and safe links, the GUI preview and saved config, mobile narrow widths, light/dark themes, Sections resizing, Masonry, native dashboard navigation and an existing Bubble Card popup. The grid sizing method leaves row height unconstrained. Actual HA layout, native editor, theme and popup compatibility remain runtime acceptance criteria.

## Standalone browser smoke tests

After building, from the repository root run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/tests/card/browser-smoke.html`. The page reports 38 checks using the existing synthetic JSON fixtures and actual compiled custom elements. It is not a full Home Assistant frontend. This test is optional/manual and is not currently part of the GitHub Actions pipeline. The Node tests in `tests/card/card-model.test.mjs` run automatically in the existing foundation CI.

## Scope and remaining work

- v0.4–v0.5: compact, summary and detailed modes, read-only text, GUI editor, local navigation, expandable details and safety advice. No image rendering yet; `images` remains the sole planned image contract. Legacy image URL aliases are not consumed.
- v0.6 image gallery, v0.7 river-height table, v0.8 broader dashboard layout compatibility. Badge mode, global card visibility, notification actions and HACS packaging are deferred.
- No mandatory Lit, bundler or new dependency is introduced for this small increment. The emitted ES modules are suitable for local development; HACS release packaging will be addressed separately.
- Native Home Assistant execution, real theme styling and mobile navigation must be verified; browser smoke tests alone do not establish these. ESLint and Prettier require the normal local dependency installation.
- The production implementation plan v2 remains unavailable; the reviewed original plan and image schema amendment v2 define the provisional enrichment contract. Do not commit restricted live BOM bulletin content.

References: [HA custom card API](https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/), [HACS dashboard publishing](https://www.hacs.xyz/docs/publish/plugin/), `ha-bom-warnings-companion-project-plan.md`, `bom-warning-image-schema-amendment-v2.md`.
