# Development and validation

BOM Alerts Companion is a TypeScript dashboard card plus two Home Assistant YAML blueprints, not an alternate implementation of the [BoM integration](https://github.com/bremor/bureau_of_meteorology). Work in the **companion repository root**. The integration maintains the warning sensor, enrichment and graphic cache; the companion handles presentation and notification decisions. See [integration compatibility](integration-compatibility.md) and the [development harness](../dev/warning-harness/README.md).

## Prerequisites

- Node.js 22+ and npm; the committed lockfile is authoritative.
- Python 3 for offline blueprint tests (install the declared test requirements).
- Home Assistant with the BoM warnings sensor for **runtime** acceptance; synthetic fixtures are used for CI and local tests.
- Chromium through Playwright for browser smoke tests.

## Build and checks

```bash
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build:card             # writes dist/bom-alerts-card.js
npm run test:bundle
npm run check                  # Node lint, format, types, tests, bundle
npm run test:coverage

python -m pip install -r tests/blueprints/requirements.txt
python -B -m unittest discover -s tests/blueprints -v

python -m pip install -r tests/card/requirements.txt
python -m playwright install chromium
python tests/card/run-browser.py

git diff --check
```

To apply formatting deliberately, use `npm run format`, then review the diff before committing. The format script covers TypeScript/tests/configuration/blueprint YAML, **not** general Markdown docs. `npm run check` builds the release JS; do not confuse that with updating Home Assistant's already loaded dashboard resource.

## Development sensor and media fixtures

Install `dev/warning-harness/bom_alerts_dev.yaml` as a Home Assistant package and select `input_select.bom_alerts_dev_scenario`. The test sensor is `sensor.bom_alerts_dev_warnings`. Use the supplied development dashboard and the dedicated DEV monitor blueprint for notifications; do not point a production automation at this synthetic sensor.

The test graphics live in `dev/warning-harness/media/bom_alerts_dev/` in the repository. Copy them into the **physical HA media root** under `bom_alerts_dev/`. If your HA media directory is `media: /mnt/metadata`, copy into `/mnt/metadata/bom_alerts_dev/`, not `/config/www/`; the served URL begins `/media/media/bom_alerts_dev/`. Some synthetic fixtures intentionally use `/media/local/bom_alerts_dev/` and therefore require the corresponding `local` media mapping or path adaptation in a custom-media-only installation. Production cached graphics stay in the integration-managed `bureau_of_meteorology/<entry-hash>/` directory.

The DEV cases cover new/revised/cleared warnings, enrichment changes, mixed-area cancellations, named-place filtering, cached/online sources and integration-published marine icons. They do not call the real BoM API. Manual HA and Android/iOS acceptance is required before removing beta status.

## Change ownership and PR discipline

- **Integration:** API access, warning identity/list fields, optional enrichment, `icon`, `images`, media storage and access policy.
- **Companion card:** Warning display, named-place filtering, cached/online source preference and HA media-source resolution.
- **Monitor blueprint:** Filter scope, snapshot lifecycle comparison, deduplication/recovery and script calls.
- **Send Warning script:** Message formatting, supplied icon forwarding, local-only attachments, recipient actions and tags.

Test a consumer change using the actual warning sensor schema and synthetic fixtures. Do not duplicate integration networking/caching in the companion. Capture exact CI commands and native test outcomes in the PR; do not label checks as passed if unrun. Never commit real warning media, tokens, signed media URLs or identifiable device details.
