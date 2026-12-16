# BOM Alerts Companion — v0.2 notification template

## Scope

This reusable Home Assistant script blueprint formats and sends one warning per call. It is independent of the dashboard card and does not poll BOM or decide when a warning starts, changes or resolves. The [v0.3 automation](notification-automation.md) owns those decisions and configures Home Assistant people, their explicit Companion App notification actions and an optional dashboard destination once. It passes the configured destinations into this script. No account-to-device mapping is assumed or implemented in this script.

The script uses the v0.1 synthetic fixtures and the image schema amendment v2. Enrichment is optional; the existing base warning data remains usable. It does not read the obsolete `image_url` or `image_urls` attributes.

## GUI setup and test

1. In `Astute4185/BOM-Alerts-Companion-for-Home-Assistant` on GitHub, open `blueprints/script/BOM.Alerts.Companion.Send.Warning.Script.yaml` on the branch or tag you want to install and copy the file URL. Use that actual URL in Home Assistant **Settings → Automations & scenes → Blueprints → Import Blueprint**. Alternatively, copy the YAML file to the HA configuration directory under `blueprints/script/ha-bom-alerts-extended/` and reload scripts. Do not edit the YAML.
2. Create a script from **BOM Alerts Companion — Send Warning (Script)**. Name it `BOM Alerts Companion Send Warning`, then select Compact, Standard or Detailed, and optionally change the title prefix or namespace. The namespace must remain stable across calls; distinguish servers if one phone is registered with multiple servers.
3. Open **Developer tools → Actions** and find the new script by name. For the standalone development test, enter an explicit Companion App action in Notification destinations (find the exact `notify.mobile_app_...` action in the action picker and copy its identifier). Add one entry per test device. Do not use a generic broadcast service. For routine use, configure recipients in the v0.3 automation rather than in this script.
4. Optionally enter a real dashboard/view path, such as `/dashboard-weather/warnings`, copied from the address bar without the server URL. A simple fragment, e.g. `/dashboard-weather/warnings#bom`, is accepted, but Bubble pop-up navigation must be tested separately. Select New and enable Send synthetic test notification. Leave Warning data and Warning location blank. Run the action.
5. Confirm the phone receives a clearly labelled TEST notification. If a dashboard link is configured, tap its body and the View warnings button separately; confirm each opens the same configured view. Otherwise verify normal app tap behaviour. Repeat on Android and iOS. Verify that the intended user can access the view. Repeat the test and check that it replaces the previous test notification.
6. To remove it, run again with Test mode enabled, the same destinations and Clear selected. This uses the same isolated test tag. Mobile OS restrictions may delay or prevent clearing.

The test payload contains synthetic text only; it neither queries BOM nor requires an active warning. To validate images, use a permitted synthetic PNG stored in a configured HA media directory. Call the script with a synthetic warning dictionary using `images: [{sequence: 1, url: /media/local/...png, content_type: image/png}]` and a test source sensor. The fixture paths in the repo are illustrative, not real served images. Verify the attachment over both local and remote Companion App connections. Do not use restricted live bulletins.

## Presentation presets

| Preset | Content |
| --- | --- |
| Compact | Warning title and optional summary; no image or additional detail. |
| Standard | Title, optional summary, safety advice, issue time in server local time, next issue and first available image. |
| Detailed | Standard plus weather situation, details and validity period where supplied. |

When a dashboard path is provided, the body tap uses `url` (iOS) and `clickAction` (Android), with the same relative dashboard path. View warnings uses the same URI. If the path is blank, these fields and the View warnings button are omitted. Official warning is an additional URI action when the source supplies a syntactically valid HTTPS URL. The integration is responsible for the provenance of that URL. The script does not fetch it. URI action behaviour and multiple URI buttons on iOS require device verification. Notification length and rendering are subject to OS limits; a detailed notification is not a replacement for the complete warning bulletin.

## Warning icons and colours

Two independent script blueprint settings, **Use warning-specific icons** and
**Use warning-specific colours**, default to enabled. Existing scripts inherit
these defaults when the updated blueprint is loaded. Disable either setting in
the script editor to omit the corresponding payload field. No automation inputs
or changes to the calling contract are required.

The script selects `notification_icon` and Android `color` using the warning's
`type`, not the title or an inferred severity. Type matching ignores case,
outer whitespace and a terminal `_warning` suffix. Unrecognised or missing
values use the generic fallback. The three fixture-backed types are flood
watch, heatwave warning and severe thunderstorm warning; the other entries are
explicit candidate type names, not a verified upstream enumeration.

| Type (after normalisation) | Icon | Colour |
| --- | --- | --- |
| flood | `mdi:water-alert` | `#1976D2` |
| flood_watch | `mdi:waves` | `#1976D2` |
| heatwave | `mdi:sun-thermometer` | `#F57C00` |
| severe_thunderstorm | `mdi:weather-lightning-rainy` | `#7B1FA2` |
| severe_weather | `mdi:weather-cloudy-alert` | `#546E7A` |
| tropical_cyclone | `mdi:weather-hurricane` | `#C62828` |
| damaging_winds | `mdi:weather-windy` | `#546E7A` |
| fire_weather | `mdi:fire-alert` | `#D84315` |
| tsunami | `mdi:tsunami` | `#00838F` |
| frost | `mdi:snowflake` | `#0288D1` |
| Unknown | `mdi:alert-circle` | `#F9A825` |
| Resolved (any type) | `mdi:check-circle` | `#2E7D32` |

New and updated warnings use the same type-specific styling. Synthetic test
notifications use the flood watch style. Clear commands retain only the tag.
The icon affects the status bar on Android; the OS may keep the app icon in
the notification drawer and ignore the requested accent colour. Other platforms
and older Companion App versions may ignore unsupported styling fields. No
`icon_url`, hosted graphics, new notification channels or dependencies are added.
Warning images, existing tags, groups, actions and navigation are unchanged.

Retest with the development harness: clear warnings, new flood warning, update
flood warning, add heatwave warning, heatwave with graphics (if media is
installed), resolve flood and clear warnings. Enable resolved notifications
for the resolved icon test, then disable them and retest clearing. Verify the
status bar and payload, not a guaranteed colour change in the notification shade.
Test each toggle independently; existing notifications may retain old styling
until replaced or dismissed. See the [Companion notification documentation](https://companion.home-assistant.io/docs/notifications/notifications-basic/).

## Calling contract used by v0.3

Use the created script entity directly and pass the following fields as action data. Direct invocation waits for the script sequence to finish; delivery receipt is not guaranteed.

| Field | Type | Required / default |
| --- | --- | --- |
| `notification_services` | List of `notify.mobile_app_*` action names | Optional; defaults to `[]` (no mobile delivery). Explicit resolved destinations only. |
| `dashboard_path` | HA-relative path | Optional; defaults to an empty string. |
| `source_entity` | Sensor entity ID | Required except synthetic test. |
| `warning` | Single warning mapping | Required except synthetic test; nonempty string ID required. |
| `warning_event` | `new`, `updated`, `resolved`, `clear` | `new`. |
| `include_summary` | Boolean | true. |
| `include_safety_advice` | Boolean | true. |
| `include_image` | Boolean | true. |
| `replace_previous` | Boolean | true. |
| `test_mode` | Boolean | false; synthetic new and clear only. |

The caller is responsible for verifying selected users and mapping them to their actual registered destinations. The script deduplicates destinations, rejects invalid service names before sending, and attempts each explicitly supplied destination independently. HA logs dispatch failures; the script does not report delivery receipts or silently fall back to a broadcast. The selected recipients' access to the dashboard is a setup/runtime check, not inferred from the path.

The notification group uses a readable label (`BOM Weather Warnings — <sensor name>` or `BOM Weather Warnings — Test`), derived from the source entity ID; a non-default namespace is appended to distinguish servers or test environments. The tag retains its original stable identity scoped by namespace, test/live, source entity and warning ID. No custom notification channel is created. When upgrading from the old group format, dismiss existing BOM test notifications before retesting: the Companion App cautions against reusing a tag in a different group. A revision changes the message but not the tag. Resolved notifications omit stale images and official links. Clear uses Companion's `clear_notification` command with the stable tag. If replacement is disabled, notifications are untagged and cannot be reliably cleared; the v0.3 automation accounts for this. Test notifications are always tagged separately so they can be cleared. Queue mode preserves call order; maximum queued/running runs is 50, a provisional resource limit. No critical alerts or acknowledgement are implemented.

The attachment is selected from `images[0]`, even when sequence is not 1. The collection is assumed to be ordered by the integration. Missing, malformed or unsupported image metadata yields a text-only notification. Only relative `/media/` paths with a simple safe path shape and PNG/JPEG/GIF MIME types are accepted. No remote fetch, base64, or legacy aliases. Media availability and authentication are not proved by the offline tests.

## Local validation

The existing npm quality checks remain unchanged. Add the offline blueprint suite using Python 3.12 (also tested with the available local Python). On Windows PowerShell:

```powershell
py -3 -m venv .local/venv
.local/venv/Scripts/python.exe -m pip install -r tests/blueprints/requirements.txt
.local/venv/Scripts/python.exe -B -m unittest discover -s tests/blueprints -v
npm run format
npm run check
```

On Linux/macOS use `python3 -m venv .local/venv` and `.local/venv/bin/python` instead. The separate **Blueprint checks** CI workflow runs the Python suite; **Foundation checks** continues to run `npm run check`. No npm dependency or lockfile change is needed. `-B` prevents Python bytecode files in the repo. The existing `.local/` gitignore entry covers the virtual environment.

Tests load the actual YAML with a safe `!input` loader, reject duplicate keys, render its Jinja templates using native values, substitute a small number of HA helpers and inspect the resulting action payloads. This validates template behaviour and YAML structure but is not native HA schema validation, a script engine test, a security audit or device delivery testing.

## Release checklist (pending runtime validation)

- Import the blueprint and create a script in HA without YAML edits; minimum HA version 2025.1 is provisional until import is tested.
- Test omitted dashboard link, empty destination list, invalid dashboard path, invalid service, duplicate destinations, failed device delivery and two registered devices without unintended sends.
- Confirm all three presets, synthetic test isolation, missing optional fields, new/updated/resolved/clear calls and tag/group behaviour.
- Verify actual Android/iOS delivery, tap navigation, both URI buttons, notification replacement and clearing, including multiple connected servers if relevant.
- Validate authenticated synthetic media, first available frame and missing-file behaviour.
- Run native HA configuration validation and inspect the script trace. Run npm checks and both CI workflows before merging.

## References

- [HA scripts and fields](https://www.home-assistant.io/docs/script/)
- [HA blueprint selectors](https://www.home-assistant.io/docs/blueprint/selectors/)
- [Companion notification navigation, grouping, tags and clearing](https://companion.home-assistant.io/docs/notifications/notifications-basic/)
- [Companion URI actions](https://companion.home-assistant.io/docs/notifications/actionable-notifications/)
- [Companion media attachments](https://companion.home-assistant.io/docs/notifications/notification-attachments/)

Upstream live-data permission and the missing production plan v2 remain outstanding. No production data contract change or backend integration modification is made here.

### Cancellation guard

Direct calls for cancelled warning records are stopped without delivery for new, updated or resolved events. The classification matches the monitor automation, including mixed severity handling. Explicit clear events remain permitted so existing tagged notifications can be removed. Synthetic test mode remains separate.
