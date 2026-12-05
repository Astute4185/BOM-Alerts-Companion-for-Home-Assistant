# v0.4 — BOM Alerts Card

This development increment adds a custom dashboard card and graphical editor. It consumes the existing warning sensor; no new integration, network requests, helpers, or notification automation changes are required. It works with the original warning sensor and the synthetic development sensor. All examples and test data are synthetic.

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

The build uses the existing TypeScript compiler and outputs four ES modules under `dist/`: `bom-alerts-card.js`, `card-model.js`, `editor.js`, and `warning-state.js`. No new npm dependencies or lockfile dependency changes are required. If your local `package.json` has been customised, merge the new `build:card` script and append it to `check`, rather than overwriting your metadata.

## Install in Home Assistant for development

1. Create a directory `www/bom-alerts-card-v04/` inside the Home Assistant configuration directory. For Container, this means the host folder mounted at `/config/www/bom-alerts-card-v04`.
2. Copy **all four** compiled `.js` files from `dist/` into that directory. Do not copy the TypeScript sources. The modules import one another and must remain together. Alternatively, extract the separately supplied runtime ZIP under `/config/www/`.
3. If `www` is newly created, restart Home Assistant. Enable Advanced Mode in your user profile if the Resources menu is unavailable.
4. In **Settings → Dashboards → Resources**, add `/local/bom-alerts-card-v04/bom-alerts-card.js` as a **JavaScript Module**. Refresh the browser/app. Use a fresh versioned folder for subsequent builds to avoid stale imported modules; remove the old resource before registering the new one.
5. Edit your dashboard and add a card. Search for **BOM Alerts Card** under the custom cards. The visual editor supplies a warning sensor dropdown, presentation selector, title and optional dashboard or popup link. Select the desired sensor; no card YAML is needed.

For the development harness select `sensor.bom_alerts_dev_warnings`. For your live dashboard select the appropriate existing BOM sensor, for example `sensor.upper_coomera_warnings_warnings`. Keep the production notification automation separate from the DEV automation. The card is read-only and requires neither automation to be enabled.

## Configuration

| GUI setting | Default | Behaviour |
|---|---|---|
| Warning sensor | Select explicitly if more than one candidate | Sensors with a warnings array or a warning-related ID; the selected entity stays selectable if unavailable. |
| Presentation | Compact | Compact displays full warning titles and count; Summary also displays the first available summary, weather situation or details and valid issue times. |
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

A compact instance on the main weather dashboard can use `navigation_path: '#warnings'` to open an existing Bubble Card popup with that hash. Add another instance to the popup in summary mode. The card has no dependency on Bubble Card. Hash navigation uses a native link; a dashboard path uses ordinary browser navigation, potentially a full page reload. Verify navigation in the target Home Assistant frontend and Companion App. The card does not create a popup or dashboard automatically.

## Smoke testing

Use the existing development scenario dropdown (`input_select.bom_alerts_dev_scenario`). If you only want to test the display, disable the DEV notification automation while doing this.

| Scenario | Expected card display |
|---|---|
| Clear warnings | 0; No active warnings |
| New flood warning | 1; flood title; summary in summary mode |
| Update flood warning | 1; revised text and issue time |
| Repeat unchanged flood | 1; unchanged content |
| Add heatwave warning | 2; separate warning rows |
| Heatwave with graphics | 2; same text presentation (images are deferred) |
| Resolve flood - keep heatwave | 1; heatwave only |
| Partial enrichment | Basic title remains usable |
| Sensor unavailable | Warning data unavailable; no all-clear count |
| Restore flood and heatwave | 2; active warnings restored |
| Clear warnings | 0; No active warnings |

Check both modes, the GUI preview and saved config, mobile narrow widths, light/dark themes, Sections resizing, Masonry, native dashboard navigation and an existing Bubble Card popup. The grid sizing method leaves row height unconstrained. Actual HA layout, native editor, theme and popup compatibility remain runtime acceptance criteria.

## Standalone browser smoke tests

After building, from the repository root run `python -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/tests/card/browser-smoke.html`. The page reports 15 checks using the existing synthetic JSON fixtures and actual compiled custom elements. It is not a full Home Assistant frontend. This test is optional/manual and is not currently part of the GitHub Actions pipeline. The Node tests in `tests/card/card-model.test.mjs` run automatically in the existing foundation CI.

## Scope and remaining work

- v0.4: compact and summary modes, read-only text, GUI editor and local navigation. No image rendering yet; `images` remains the sole planned image contract. Legacy image URL aliases are not consumed.
- v0.5+: detailed information and safety advice, v0.6 image gallery, v0.7 river-height table, v0.8 broader dashboard layout compatibility. Badge mode, visibility options, notification actions and HACS packaging are deferred.
- No mandatory Lit, bundler or new dependency is introduced for this small increment. The emitted ES modules are suitable for local development; HACS release packaging will be addressed separately.
- Native Home Assistant execution, real theme styling and mobile navigation must be verified; browser smoke tests alone do not establish these. ESLint and Prettier require the normal local dependency installation.
- The production implementation plan v2 remains unavailable; the reviewed original plan and image schema amendment v2 define the provisional enrichment contract. Do not commit restricted live BOM bulletin content.

References: [HA custom card API](https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/), [HACS dashboard publishing](https://www.hacs.xyz/docs/publish/plugin/), `ha-bom-warnings-companion-project-plan.md`, `bom-warning-image-schema-amendment-v2.md`.
