# v1.2.0-beta.1 — duplicate notification suppression (test release)

**Status:** beta; synthetic/offline checks only. Not yet approved for production notifications.

## Changes

- The default revised-warning policy now requires **both** a strictly newer valid issue timestamp and a material content change. Equivalent timestamps in different offsets, backwards revisions, and same-issue enrichment changes do not alert.
- The new **Require a new issue time for revised warning alerts** toggle lets users opt out when the data source updates important content without advancing issue time. **Suppress unchanged warning renewals** continues to control material comparison; disabling it reverts to newer-issue-time-only alerts.
- Startup and unavailable-data reconciliation is now disabled by default to avoid repeatedly announcing all active warnings. It can be enabled to catch warnings observed after downtime; that may resend alerts.
- Mixed-area cancellation records with both `CAN` and active severity codes are retained for notifications even when their issue type indicates cancellation. Fully cancelled warnings remain excluded. The notification script and monitor automation share this policy.
- Notification script attachments prefer cached HA `images[].local_url`. Legacy local-only `images[].url` remains supported. Remote BoM image URLs are not used as mobile attachment URLs.
- Graphic change detection supports the integration's 64-character SHA-256 cache filenames, with 16-character legacy fixtures still accepted.
- Expanded offline tests and synthetic development scenario **New issue with safety advice**. See `dev/warning-harness/README.md`.

## Testing and limitations

Run `python -B -m unittest discover -s tests/blueprints -v`, `npm run check`, and `python tests/card/run-browser.py` from the repository root after installing dependencies. The blueprint suite checks Jinja templates but **does not simulate Home Assistant's native automation engine**. Validate actual blueprint import, mobile device delivery, media permission, retries, HA restart and stale warning handling on a test instance.

This remains a stateless automation: there is no durable record of delivered revisions or cross-automation deduplication. Multiple automations targeting the same mobile device can still generate duplicate notifications. A new warning first seen while the sensor was unavailable may not notify with recovery reconciliation disabled. The strict gate may suppress important same-issue corrections. Use the toggle intentionally and retain official warning channels.

## Publishing

Merge the beta source and confirm CI is green before creating a **new, unused** annotated `v1.2.0-beta.1` tag on `main`. The GitHub release workflow accepts `-beta.N` tags and publishes them as prereleases. Do **not** retag or overwrite an existing release. `package.json` and `package-lock.json` both contain `1.2.0-beta.1`; the tag governs HACS delivery.
