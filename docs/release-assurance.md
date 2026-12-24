# Release assurance checklist

This is a maintainer checklist, not a claim that all acceptance tests passed. Keep release evidence private when it contains real warning data, signed URLs, device identifiers or Home Assistant traces. Only independently authored synthetic fixtures and media may be included in public evidence.

## Automated regression

- `npm ci && npm run check && npm run test:coverage` validates lint, format, TypeScript, schema, model, bundle registration and HACS filename.
- `python -m pip install -r tests/blueprints/requirements.txt` then `python -B -m unittest discover -s tests/blueprints -v` validates notification lifecycle logic and template behaviour.
- `python -m pip install -r tests/card/requirements.txt` then `python -m playwright install chromium` and `python tests/card/run-browser.py` runs both existing browser smoke suites against the compiled bundle using an in-memory synthetic fixture transport. No live network requests or Home Assistant instance are required. The Foundation checks workflow runs these suites on PRs and main. The release workflow runs them on new tagged versions containing the runner.
- `npm audit` assesses installed development dependencies. Investigate advisories before release; do not use force-upgrades as a substitute for review.

## Review coverage and residual risk

| Area | Offline control | Native verification still required |
| --- | --- | --- |
| Content injection | Warning text rendered as text; credential-free HTTPS links with noopener/noreferrer; strict local navigation paths. | Verify frontend navigation and any external links in actual integration data. |
| Protected media | Canonical local media paths, matching signed resolver URL, MIME restrictions, no redirects, bounded 10 MiB streaming consumption, on-demand requests and cancellation. | Actual HA media resolution, permissions, mobile WebView and image decoder behaviour. Large decoded dimensions are not bounded by compressed byte count. |
| Resource management | Object URLs revoked, timers cancelled, stale generations ignored, slideshow suspended on hidden document. | Long-running dashboard, repeated navigation and image updates; inspect network and browser memory. |
| Accessibility | Keyboard controls, labels, native disclosure/dialog, text tendency indicators and reduced-motion handling. | Screen reader behaviour, focus order, contrast in actual themes, touch and keyboard access. |
| Warning lifecycle | Invalid/unavailable data not treated as clear; independent warnings and synthetic lifecycle tests. | Actual production sensor and notification delivery, recovery and duplicates. |
| Distribution | Exact filename in manifest, tested bundle and tag-based release assets; no replacement of published differing assets. | GitHub Actions publishing, HACS install, update and rollback. |

## Native acceptance — record actual results before public readiness claim

| Gate | Test | Result |
| --- | --- | --- |
| R01 | Fresh HACS custom repository installation, correct JS module and no duplicate resources | Pending |
| R02 | Migration from manual runtime, existing cards and editor settings preserved | Pending |
| R03 | HACS update and rollback using two releases | Pending |
| R04 | All four card modes, dates, safety disclosure, flood table and graphics | Pending |
| R05 | Clear/unavailable/recovery and same-count warning revisions; hide-when-clear reappears | Pending |
| R06 | Slideshow stability, failed graphics, caption gaps and resource cleanup | Pending |
| R07 | Sections, Masonry, optional Bubble Card, light/dark themes and mobile/desktop | Pending |
| R08 | Screen reader, keyboard, focus visibility, touch targets and theme contrast | Pending |
| R09 | Actual upstream sensor compatibility; optional missing enrichment degrades gracefully | Pending |
| R10 | Android/iOS notifications, revisions, resolution, actions and device grouping | Pending |
| R11 | Audit repository history and assets for private/restricted data; dependencies and CI | Pending |
| R12 | Record tested HA/HACS/integration versions; set minimum HA only after evidence | Pending |
| R13 | HACS validation passes without ignored checks | Pending |
| R14 | Upstream `warning.icon` matches outgoing notification icon, except resolved/clear; custom media identifier and online/cached fallbacks tested | Pending |

## Default HACS catalogue

The custom repository route works independently of default listing. Before submitting to the [HACS default repository](https://github.com/hacs/default), verify the public repository description, topics, licence, Issues, README image and installable release. Run HACS validation without ignores, create a new full release after a successful validation run, and submit an alphabetically ordered entry in the `plugin` list as the owner or major contributor. See [official inclusion requirements](https://www.hacs.xyz/docs/publish/include/). A standalone synthetic card screenshot is supplied; actual native HA screenshots are preferable when safely available. Approval is external and cannot be guaranteed.
