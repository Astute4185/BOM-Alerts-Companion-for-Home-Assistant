# Notification script — v1.2.0-beta.2

The **Send Warning (Script)** blueprint formats and dispatches one warning received from the Monitor Warnings automation. It does **not** retrieve warning data from BoM or poll Home Assistant sensors itself. It can be reused across locations and automations. The warning sensor is provided by [bremor/bureau_of_meteorology](https://github.com/bremor/bureau_of_meteorology); see the [integration compatibility guide](integration-compatibility.md) for sensor, media and icon contracts.

## Setup and presets

Import `blueprints/script/BOM.Alerts.Companion.Send.Warning.Script.yaml`, create a script, then select its **Presentation**, **Use warning-specific icons**, **Use warning-specific colours**, title prefix and notification namespace. The preferred installation path is the Home Assistant blueprint GUI, not editing the YAML directly. Keep the automation blueprint at the same companion release version.

| Preset | Message content |
| --- | --- |
| Compact | Title and optional summary; no image. |
| Standard | Title, summary, safety advice, issue time, next update and first supported local image when provided. |
| Detailed | Standard plus supplied weather situation, details and validity information. |

Missing optional content is omitted. Long alerts may be shortened by the OS; do not use notifications as a substitute for the complete official warning.

## Integration-driven icons and independent colours

With **Use warning-specific icons** enabled (default), `warning.icon` is the **only** source of a new/updated notification's custom icon. A syntactically valid `mdi:` slug such as `mdi:weather-windy` is forwarded unchanged as `data.notification_icon`. If the integration supplies no valid icon, this field is **omitted**; the script does not infer a substitute from `type`.

Resolved warnings deliberately use `mdi:check-circle`, and `clear_notification` commands contain only the tag. The **Use warning-specific colours** setting controls a separate type-based Android `color` value; disabling or changing colours does not alter icon selection. Different Android/iOS versions may ignore or display these fields differently. Mobile rendering needs native validation.

## Script call contract

| Field | Input | Default/usage |
| --- | --- | --- |
| `notification_services` | List of explicit `notify.mobile_app_*` action names | `[]`, skips mobile delivery. |
| `dashboard_path` | HA-relative view path | Empty = normal app tap behaviour. |
| `source_entity` | Source warnings sensor entity ID | Required for live warnings; test mode uses isolated identity. |
| `warning` | Single warning mapping, including `id` | Required for live events; optional in synthetic test mode. |
| `warning_event` | `new`, `updated`, `resolved`, `clear` | `new`. |
| `include_summary`, `include_safety_advice`, `include_image` | Booleans | `true`. |
| `replace_previous` | Boolean | `true`, supplies stable replacement tag. |
| `test_mode` | Boolean | `false`, produces an isolated synthetic test message. |

The automation supplies these values. The script validates and deduplicates recipients; it does not infer device ownership from Home Assistant person IDs. Failures appear in script/automation traces and HA logs rather than guaranteed device delivery receipts.

## Navigation, tags and clearing

When configured, a HA-relative dashboard path is sent for the mobile notification body tap (`url`/`clickAction`) and a **View warnings** action. A safe supplied `warning_url` may add a separate **Official warning** action. A dashboard link is not the public BoM warning page. Resolved messages omit obsolete graphics and official warning links.

<<<<<<< HEAD
Tags identify a warning by namespace, test/live mode, source entity and warning ID. The script hashes the JSON identity using SHA-256 and prefixes the first 60 hexadecimal characters with `bom:`. The resulting 64-byte ASCII tag fits the [APNs collapse identifier limit](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns) and remains stable across new, updated, resolved and clear events. Updating a warning should **replace** its previous tagged message on supported devices, but replacement is not guaranteed silent. A `clear` event issues `clear_notification` for the known tag. With replacement disabled, untagged messages cannot reliably be cleared. Avoid multiple automations delivering the same warning to the same phone. Notification groups are unchanged by the tag fix. Notifications sent with the former JSON-based tags cannot be replaced or cleared by the new hashed tags; manually dismiss those older notifications once after upgrading.
=======
Tags identify a warning by namespace, source entity and warning ID. Updating a warning should **replace** its previous tagged message on supported devices, but replacement is not guaranteed silent. A `clear` event issues `clear_notification` for the known tag. With replacement disabled, untagged messages cannot reliably be cleared. Avoid multiple automations delivering the same warning to the same phone. Notification groups may differ across older releases; dismiss obsolete grouped notifications when upgrading.
>>>>>>> origin/main

## Local image attachments (not online image fallback)

The script selects the first record in the ordered `warning.images` array, with a supported PNG/JPEG/GIF MIME and safe local `/media/<identifier>/...` path. It prefers `local_url`, then accepts a legacy local-only `url`. The script **does not** send a remote BoM product URL as a mobile attachment, does not download it, and cannot verify that a valid-looking local path is still readable. A phone may therefore receive text only while the dashboard card can display the same warning using online fallback.

For custom media configuration (`media: /mnt/metadata`), the integration-produced `/media/media/bureau_of_meteorology/...png` form is correct. See [Integration compatibility](integration-compatibility.md#graphics-source-url-cache-and-media-identifier). Older fields `image_url` / `image_urls` are not supported.

## Testing

Run `python -B -m unittest discover -s tests/blueprints -v` for YAML/Jinja regression tests and `npm run check` for the card and bundle. Use the [development harness](../dev/warning-harness/README.md) for synthetic new, updated, resolved, clear, image and marine-icon scenarios. Check the actual script trace's `data.notification_icon` and `data.image`, then verify native Android/iOS delivery, replacement, clearing, navigation, grouping and attachment access. Offline tests do not emulate the mobile OS or certify Home Assistant runtime compatibility.

References: [Home Assistant scripts](https://www.home-assistant.io/docs/script/), [Companion notifications](https://companion.home-assistant.io/docs/notifications/notifications-basic/), [notification attachments](https://companion.home-assistant.io/docs/notifications/notification-attachments/).
