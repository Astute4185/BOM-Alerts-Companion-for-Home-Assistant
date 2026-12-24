# How BOM Alerts Companion works with the BoM integration

**Applies to:** BOM Alerts Companion `v1.2.0-beta.2` and the warning fields implemented in the supplied V2 [Bureau of Meteorology integration](https://github.com/bremor/bureau_of_meteorology). Confirm the installed integration version and sensor attributes: optional warning enhancements are not guaranteed in every upstream release.

BOM Alerts Companion is an **independent Home Assistant consumer**, not another BoM integration. It reads the warning sensor produced by `custom_components/bureau_of_meteorology` and does not create BoM warning entities, poll the BoM warning endpoints, or manage the integration's stored files.

```text
BoM API
   |
   v
bremor/bureau_of_meteorology (fetch, map, enrich, cache)
   |
   v
Home Assistant warnings sensor: state=count, attributes.warnings=[...]
   |                                        |
   +--> BOM Alerts Card (render/filter)     +--> Monitor Warnings blueprint
                                                   |
                                                   v
                                               Send Warning script
                                                   |
                                                   v
                                            HA mobile_app notify actions
```

## Responsibilities and feature switches

| Function | Owner | How to configure |
| --- | --- | --- |
| Choose location and create warning sensor | BoM integration | **Settings → Devices & services → Bureau of Meteorology → Configure**; enable warnings. |
| Fetch warning list and additional bulletin text | BoM integration | Enable **Warning Enrichment** if supported; it makes additional BoM requests. |
| Download/cache warning graphics | BoM integration | Enable **Cache Warning Images**, plus warnings and enrichment; requires a configured HA media directory. |
| Publish `icon`, warning text, `images` and `local_url` | BoM integration | Check **Developer Tools → States** on the actual warnings sensor. |
| Select which warnings to display, and prefer cached vs online images | Companion card | Card editor, or `include_locations`, `exclude_locations`, `show_images`, `prefer_cached_images`. |
| Decide new/updated/cleared notifications and filter recipient scope | Monitor Warnings blueprint | Set selected warning sensor, type/place filters, update and recovery preferences. |
| Compose/send notification and choose icon/attachment | Send Warning script blueprint | Script editor; receives the warning object from the monitor. |

The card and blueprints can run independently. The card does **not** require the automation. The automation and script do **not** require the card. Installing the card through HACS does **not** install or update the two blueprints.

## Sensor contract

Select the integration's **warnings sensor**, not a forecast entity or an arbitrary weather entity. Its state is the warning count; its `warnings` attribute is a list of warning objects. Optional fields may be absent. See [Data schema](data-schema.md) for field-level compatibility.

A valid available sensor with state `0` **and** `warnings: []` is clear. `unknown`, `unavailable`, malformed counts, missing/inconsistent arrays and invalid identities are **not** all-clear signals. The integration's authoritative current list controls whether a warning is active; the companion must not resolve a warning just because a section mentions cancellation, an expiry passes, or optional enrichment fails.

New and updated warnings are identified by the source `id` and `issue_time`. Notification suppression also compares material content; it is not a durable log of every delivered revision. If Home Assistant is offline during a warning, defaults intended to prevent duplicate recovery sends can miss a notification.

## Warning icons: integration is authoritative

The card uses a valid `warning.icon` first, and retains a card-local visual fallback for older integrations. For new and updated **mobile notifications**, the Send Warning script forwards a valid `warning.icon` unchanged as `data.notification_icon`; it **does not derive another icon from the warning type**. Missing or invalid icons omit that optional notification field.

A **resolved** notification deliberately uses `mdi:check-circle`; a **clear** command sends no icon. Notification colours are independently chosen by the script and may still use the warning type. Android/iOS rendering of `notification_icon` is platform-dependent; a correct outgoing payload does not guarantee identical appearance on every device.

## Graphics: source URL, cache and media identifier

The integration supplies each image in one ordered `images` array:

```yaml
images:
  - sequence: 1
    url: https://api.bom.gov.au/apikey/v1/products/IDQ21041
    content_type: image/png
    cache_status: cached
    local_url: /media/media/bureau_of_meteorology/<entry-hash>/<content-hash>.png
```

The ID and hashes above are **illustrative**. `url` is the BoM product URL; `local_url` is an optional Home Assistant media URL published by the integration. `cache_status` is a hint, not proof of media access.

For example, if Home Assistant uses:

```yaml
homeassistant:
  media_dirs:
    media: /mnt/metadata
```

then the physical cached file is under `/mnt/metadata/bureau_of_meteorology/<entry-hash>/...png`, while its URL starts with `/media/media/bureau_of_meteorology/...`. The first `media` is HA's URL prefix; the second is the configured **media identifier**. This is correct. Do **not** move the integration's files into `/config/www`, create duplicate graphics for the card, or rewrite `media` to `local`.

The Home Assistant media picker expresses that same file as:

```text
media-source://media_source/media/bureau_of_meteorology/<entry-hash>/<content-hash>.png
```

The card resolves the local media reference through HA's authenticated `media_source/resolve_media` interface, then loads the returned signed URL. In Summary/Detailed modes, **Prefer cached images** (`prefer_cached_images: true`, default) tries `local_url` first and falls back to the permitted BoM `url`. Turning it off reverses that order. Online images are requested by the **browser** and may fail due to BoM access controls or CORS; the card does not send HA credentials to BoM. Compact/Badge modes do not render image galleries.

The notification script is different: it can attach the first valid **local** `/media/<identifier>/...` URL, but does not use a remote BoM product URL as a phone attachment or attempt the card's browser fallback. Missing cached media can therefore mean **text-only notifications** even when the dashboard card can display an online image.

For a dashboard failure, inspect **Developer Tools → States** for the `images` entry, confirm the PNG opens in HA's Media browser, verify the card is in Summary/Detailed mode with graphics enabled, and check the loaded `bom-alerts-card.js` resource/build (remove duplicate resources and refresh). For a phone failure, inspect the **notification script trace**, the outgoing `data.image` path, device access and the mobile app's attachment behaviour. Do not publish signed media URLs or Home Assistant tokens in issues.

## Named-place and type filtering

Cards and monitor automations each have independent `include_locations` and `exclude_locations` lists. Empty lists show/notify for all names; a populated include list requires at least one textual match; **an excluded match overrides an included match for the whole warning**. Matching is case-insensitive using whole words/phrases in `title`, `sub_title`, `area_summary`, `summary`, `details` and `river_heights[].location` where supplied. Filtering is **not** spatial polygon/coordinate coverage. A warning can affect a town without naming it, and a warning mentioning both an included and excluded town is excluded entirely.

The card filters only what it displays. The monitor applies its own filters before computing notification events. A warning leaving notification scope may clear an existing tagged phone alert without the BoM bulletin actually being resolved. Do not use text matching as a replacement for official emergency warning channels.

## Version alignment, troubleshooting and support boundaries

1. Confirm the warnings sensor is enabled in the installed [BoM integration](https://github.com/bremor/bureau_of_meteorology), and inspect its real attributes. Upstream source and releases: [repository](https://github.com/bremor/bureau_of_meteorology) · [releases](https://github.com/bremor/bureau_of_meteorology/releases).
2. Install/update the companion card independently; verify the loaded JavaScript build. Import/re-import **both** blueprint files from the **same companion release** when automation behaviour changes.
3. Test the [synthetic development harness](../dev/warning-harness/README.md) before connecting a live warning sensor. It never needs to download live BoM bulletins.
4. Report wrong/missing sensor fields, failed enrichment or broken cache files against the **integration**; report card rendering, filtering, notification deduplication or script payload issues against **BOM Alerts Companion**. Verify which side owns the failure before filing.

References: [Home Assistant media source](https://www.home-assistant.io/integrations/media_source/), [local media setup](https://www.home-assistant.io/more-info/local-media/setup-media/), [Companion App notification attachments](https://companion.home-assistant.io/docs/notifications/notification-attachments/).

**Limitations:** This is an implementation-alignment document for the supplied V2 integration and companion beta.2 code, not an official BoM API contract, an assurance of future upstream attribute stability, or proof of live HA/iOS/Android compatibility.
