# Warnings sensor data contract — companion beta.2

The [Bureau of Meteorology integration](https://github.com/bremor/bureau_of_meteorology) publishes the warning sensor. BOM Alerts Companion consumes its **Home Assistant state and attributes**, not the raw BoM API response. The [integration compatibility guide](integration-compatibility.md) describes ownership, media paths and setup.

This document reflects the supplied V2 integration and companion `v1.2.0-beta.2` implementations. Some attributes require integration-side enrichment/cache options and may be absent on other upstream versions. Consumer inputs are validated defensively; these tables are not a guarantee of fields in every BoM warning.

## Entity envelope and lifecycle

| HA field | Expected meaning |
| --- | --- |
| `entity_id` | Configured warning sensor, e.g. `sensor.my_location_warnings`. |
| `state` | Numeric warning count as a string when valid; `unknown` / `unavailable` on failure. |
| `attributes.warnings` | Ordered array of warning mappings; `[]` for a valid clear list. |
| `attributes.response_timestamp` | Optional integration response timestamp; **not** the per-warning issue time. |
| `attributes.attribution` | Source attribution, when supplied. |

A **clear** requires an available sensor with a consistent count of zero and an empty array. A missing/inconsistent array, a duplicate/invalid ID, an unavailable entity or stale fallback must **not** cause resolved notifications. Cancellations within multi-area bulletins are not automatically whole-warning cancellations. The companion uses `id` for identity and `issue_time` for revision gating, with the warning list controlling membership.

## Warning object

| Field | Type | Treatment |
| --- | --- | --- |
| `id` | string | Authoritative warning/product identifier; mandatory for notification tracking. |
| `type`, `title` | string | Warning category and display title; unknown categories remain valid. |
| `icon` | `mdi:` string, optional | Integration-provided icon; preferred by card and passed through to new/updated mobile notifications if valid. |
| `short_title`, `area_state_code`, `sub_title` | string, optional | Display/filter context; do not fabricate missing values. |
| `area_summary` | string or string array, optional | Supplied affected-area wording for named-place matching. |
| `severity_code` | array, optional | Preserve mixed codes such as `CAN` plus active severity; never equate `CAN` anywhere to whole-warning resolution. |
| `issue_type`, `phase` | string, optional | Source/list lifecycle indicators; not an independent authoritative resolution event. |
| `issue_datetime_utc`, `issue_time` | timestamp string, optional | The latter is the legacy-compatible revision field; preserve source value. |
| `expires_datetime_utc`, `expiry_time` | timestamp string, optional | Display source expiry; do not resolve only because this passes. |
| `summary`, `weather_situation`, `details`, `safety_advice` | string, optional | Enriched bulletin text. |
| `next_issue`, `validity_period`, `warning_url` | string, optional | Supplied next update/validity/official page; validate URLs before linking. |
| `enrichment_status` | string, optional | Diagnostic hint about optional text enrichment; not warning availability. |
| `reference_links` | array of strings or `{title, url}` objects, optional | Companion accepts both forms; only safe HTTPS destinations are presented. |
| `river_heights` | array of observations, optional | Structured observations; see below. |
| `images` | array of graphics, optional | Single ordered collection; see below. |

Other source fields can be present. Unknown type/phase values must not suppress warnings by default. Older integrations may lack enriched fields, but the base title/list should continue to render.

### Structured river observations

```yaml
river_heights:
  - location: Example River Gauge
    height: 2.1
    unit: m
    tendency: steady
    observation_time: '2026-12-20T03:00:00Z'
```

`location` and a finite numeric `height` are required; `unit` is supplied by the source. `tendency` and `observation_time` are optional. Zero and negative readings are valid numeric values. The companion preserves supplied order and does not query river observation services independently.

### Warning graphics

```yaml
images:
  - sequence: 1
    url: https://api.bom.gov.au/apikey/v1/products/IDQ21041
    content_type: image/png
    cache_status: cached
    local_url: /media/media/bureau_of_meteorology/<entry-hash>/<content-hash>.png
```

This is a **synthetic path example**; the local media identifier, entry hash and image hash depend on the integration and HA configuration. `sequence`, `url` and `content_type` describe the source graphic; `local_url` is present only when a local copy is published. Optional `title`, `alt_text` and `caption` are supported. `cache_status: cached` alone does not establish that the browser/phone can read the file.

The card may use a safe online BoM product `url`, a valid cached `local_url`, or a legacy local media `url`. It resolves local media using Home Assistant's media source interface and provides per-image fallback. The **notification script only attaches local `/media/<identifier>/...` paths**, not BoM API URLs. Do not use legacy aliases `image_url` or `image_urls`, and do not store raw bytes or signed media URLs in entity attributes.

## Consumer rules

- **Card:** View-only; filters the published warning list for display and uses the integration's icon first, with a visual fallback for legacy data. Filters do not change the source sensor.
- **Monitoring automation:** Validates state/list, filters type/place names, compares old/new snapshots, and decides `new`, `updated`, `resolved` or `clear` calls. Defaults require a new issue time plus substantive content changes for revised alerts; it does not retain persistent delivery history.
- **Send Warning script:** Receives one warning object and dispatches configured mobile notification actions. For `new`/`updated`, uses valid `warning.icon` **without a type-derived icon fallback**. For `resolved`, uses `mdi:check-circle`; for `clear`, sends only the tag. Colour selection is independent. Notifications may be text-only when local media is unavailable.
- **Location filtering:** Applies case-insensitive whole-word/phrase matching against supplied location-related text; exclusion wins, and no polygon coverage is computed. See [integration guide](integration-compatibility.md#named-place-and-type-filtering).

Only authored synthetic test fixtures belong in the public repository. Never commit live warning media, captured BoM payloads, auth signatures or device identifiers.
