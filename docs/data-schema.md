# Warning sensor contract (v0.1 — provisional)

BOM Alerts Companion consumes the existing Home Assistant Bureau of Meteorology warning entity. It does not call BOM directly. The contract models the HA entity (`entity_id`, string `state`, `attributes`), not an HTTP response envelope.

## Reference precedence

- As-built POC archive, commit `2af61fe7374c0a1346f4c119f03dfe54567b0df7`: `sensor.py` (`WarningsSensor`), `tests/warning_replay.py`, `warning_parser.py`, `warning_river_heights.py`, `warning_cache.py`, `warning_enrichment.py` and API docs.
- `bom-warning-production-implementation-plan.md`: feature boundaries and proposed non-image enrichment.
- `bom-warning-image-schema-amendment-v2.md`: overrides the POC and earlier plans for image output. It is authoritative for the planned image schema only.
- `ha-bom-warnings-companion-project-plan.md`: downstream product requirements, including user-based notification routing and configurable dashboard destination.
- Missing: `bom-warning-production-implementation-plan-v2.md`; reconcile non-image fields before declaring the public production contract stable. The supplied POC is not a verified current upstream checkout.

Keep private reference assets and the POC archive outside the public repository unless redistribution is authorised. Fixtures here are newly written synthetic data. No actual bulletin content, media or credentials are included.

## Entity state

| Field | Contract |
|---|---|
| `entity_id` | HA sensor entity ID, selected by the user. |
| `state` | String warning count when available; `unknown` or `unavailable` when not. |
| `attributes.warnings` | Array of warning objects when the list is valid, including an empty array for no active warnings. May be absent or stale on unavailable entities. |
| `attributes.response_timestamp` | Source response timestamp when supplied. |
| `attributes.copyright`, `attributes.attribution` | Supplied source metadata when present. Preserve attribution. |

Clear requires a valid zero count and an empty list. Unavailable, unknown, missing or inconsistent data is not an all-clear. The small `classifyWarningState` helper only checks the envelope and count; it is not a full runtime decoder. Consumers must validate fields before rendering or acting on them. Do not send resolved notifications during data failure. A warning list is authoritative only when the entity is available; do not infer resolution from timestamps or `enrichment_status` alone.

## Individual warnings

| Fields | Type | Availability |
|---|---|---|
| `id`, `type`, `title`, `short_title`, `state`, `warning_group_type`, `issue_time`, `expiry_time`, `phase` | strings | Baseline examples; consumers must tolerate malformed or missing runtime values. |
| `summary`, `weather_situation` | strings | Optional, PR 2 |
| `enrichment_status` | string | Optional, PR 2; final enum and semantics unresolved |
| `details`, `safety_advice`, `next_issue`, `validity_period`, `warning_url` | strings | Optional, PR 3 |
| `warning_number` | integer | Optional, PR 3, provisional |
| `reference_links` | array of `{title, url}` | Optional, PR 3 |
| `river_heights` | array of observations | Optional, PR 4 |
| `images` | ordered array of image objects | Optional, PR 5; PR 6 reuses the contract if undertaken |

Use ID and supplied issue time as the revision pair; scope tracking by selected entity/location. A missing ID or issue time is not a reliable revision. Do not infer severity from `warning_group_type`, and do not restrict warning types or phases to a closed enum. `next_issue` and `observation_time` retain source wording, not necessarily machine-readable timestamps. Unknown extra attributes are permitted at runtime. Treat all text and URLs as untrusted input; future consumers must escape text and validate allowed links/media paths. Do not render arbitrary HTML.

### River height observation

Required: `location` (string), `height` (finite number), `unit` (string; POC supports `m`). Optional: `tendency` and `observation_time` (strings). Preserve supplied row order; zero and negative valid heights are not missing values.

### Warning images — amendment v2

Current integration image entry: `sequence` (positive integer), `url` (BoM HTTPS product URL), `content_type` (validated MIME type); optional `local_url` (HA media URL when cached) and `cache_status`. Legacy fixtures may have a local media `url`. For mobile notification images, prefer a safe `local_url`, falling back only to a legacy local `url`; do not forward a remote product URL as a mobile attachment. Optional: `title`, `alt_text`, `caption` (strings). Use the one ordered `images` array; omit it when no usable images exist. Never emit or require `image_url` or `image_urls`. Preserve original source positions and gaps; a first available image may have sequence 2 or higher. An image-only update is not a new warning revision. Text enrichment success does not certify image availability. Fixture URLs illustrate paths only; actual HA media identifiers vary and these files do not exist.

## Shared fixtures and future consumers

JSON fixtures use the HA state shape for future TypeScript and blueprint tests. They include baseline, revised, resolved, unavailable (with stale attributes), unknown, malformed, river observations, zero/one/multiple images, sequence gaps and enrichment failure. They are static scenarios with synthetic dates; tests do not compare them to wall-clock time. No HA runtime or mobile testing has occurred in v0.1.

The future automation must select users through a GUI-supported routing mechanism, not treat user IDs as notification actions; pass selected destinations and the configured HA-relative dashboard path to the notification script. Future Android/iOS taps must navigate to that configured view. These are companion configuration requirements, not BOM warning fields. The card must remain independent of Bubble Card and notification automation. All are deferred to their respective feature phases.
