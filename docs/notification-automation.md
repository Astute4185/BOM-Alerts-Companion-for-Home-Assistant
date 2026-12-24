# Monitoring automation — v1.2.0-beta.2

The **Monitor Warnings** automation watches one [Bureau of Meteorology integration](https://github.com/bremor/bureau_of_meteorology) warnings sensor, validates its list, compares eligible warning records and calls the companion's **Send Warning** script. The monitoring automation makes no BoM API requests. It can be used without the dashboard card.

For the producer/consumer boundary, warning fields, image storage and notification icon rules, see [How the companion interacts with the integration](integration-compatibility.md).

## Installation and upgrade

1. Import `blueprints/script/BOM.Alerts.Companion.Send.Warning.Script.yaml` from the same companion release and create a script instance. Set its presentation preset, icon/colour preferences and namespace.
2. Import `blueprints/automation/BOM.Alerts.Companion.Monitor.Warnings.Automation.yaml` and create an automation. Select the **actual BoM warnings sensor**, the script instance, intended Home Assistant people and explicit `notify.mobile_app_*` actions for their registered devices.
3. Optionally provide a relative dashboard path (e.g. `/dashboard-weather/warnings`). The card is not installed automatically and is not required for notification delivery.
4. Save, run **Run actions** for a synthetic test, then validate an isolated [DEV scenario](../dev/warning-harness/README.md) before enabling live notifications.

Importing a new blueprint **does not** update an installed HACS card or the BoM integration. Re-import the same version of both blueprint YAML files, overwrite the originals, reload scripts/automations and inspect saved instance inputs. Do not direct test automation output to real recipients unexpectedly.

## Notification lifecycle and duplicate control

The automation processes only valid available warning snapshots. A valid empty list is clear. Missing, malformed or unavailable lists are **not** all-clear events. Mixed-area cancellation codes do not by themselves resolve an entire bulletin. Each source entity and product `id` is handled independently.

| Event | Behaviour |
| --- | --- |
| New eligible warning | Send `new` if **Notify on new warnings** is enabled. |
| Updated eligible warning | Send `updated` when revision/material-change rules qualify. |
| Removed from a valid current list | Send `resolved` when enabled, otherwise clear its tagged alert if replacement is on. |
| Warning becomes excluded by a type/place filter | Clear its previous tagged alert if replacement is on; **do not claim the BoM warning resolved**. |
| Sensor unavailable or list inconsistent | Do not clear or resolve; wait for valid data. |
| HA restart or valid recovery after unavailable data | Default is **not** to resend current warnings; opt-in recovery reconciliation can repeat notifications. |

The beta defaults to **Suppress unchanged warning renewals = on** and **Require a new issue time for revised warning alerts = on**. Both a changed issue time and a substantive content difference are therefore required for a revised-warning message. This suppresses repeated enrichment text updates within the same issue time but can miss important corrections that retain that timestamp. Disable the issue-time requirement to allow those corrections, accepting the higher duplicate risk.

Optional comparison toggles cover river observations, expiry changes and content-hash changes in cached graphic filenames. Image-first-availability refresh is separate and off by default. Tags allow replacement/clearing but do **not** guarantee silent updates on devices. This is snapshot comparison, not persistent delivered-notification history. Overlapping automations targeting the same phone may still send duplicates.

## Filters

**Warning type filters** use exact case-sensitive values supplied by the integration's `type` field, e.g. `marine_wind_warning`. Empty inclusion means any type; exclusion wins.

**Named-place filters** use `include_locations` and `exclude_locations`. Enter one place name per input. Both empty means all warnings. An inclusion requires at least one explicit textual mention; an exclusion overrides it for the **entire warning record**. Matching is case-insensitive with word/phrase boundaries in supplied title/area/summary/details and river gauge names; it does not evaluate geographic polygons. A district-level warning may be relevant despite not naming your town. The monitor applies filters to both previous and current valid snapshots, so a warning moving out of scope can clear its prior tag.

Filters in the dashboard card are configured **separately**; card preferences do not automatically change notification delivery. Changes to an automation's filter configuration are not a guaranteed retroactive cleanup of existing phone notifications.

## Warning graphics and icons

The script forwards a valid integration-provided `warning.icon` directly to `data.notification_icon` on **new/updated** alerts. It does **not** maintain another warning-type icon mapping. Missing/invalid `icon` omits the field. **Resolved** uses `mdi:check-circle`; **clear** sends only its notification tag. The separately configurable notification colour can still be type-based. Whether a mobile OS shows the requested MDI icon is device-specific.

For attachments, the script inspects the first ordered image in `warning.images`. It uses a safe `local_url` (or legacy local `/media/...` `url`) when the type/path is supported. A remote `https://api.bom.gov.au/.../products/...` image is **not** sent as a mobile attachment. A file can be present in the sensor but inaccessible to the device; the template checks the path, not filesystem availability.

Example with a **custom HA media directory**:

```yaml
homeassistant:
  media_dirs:
    media: /mnt/metadata
```

In this case `/media/media/bureau_of_meteorology/...png` is correct; it corresponds to `/mnt/metadata/bureau_of_meteorology/...png`. This does not need copying to `/config/www` and should not be changed to `/media/local`. The card and script have different image delivery mechanisms; see [Integration compatibility](integration-compatibility.md#graphics-source-url-cache-and-media-identifier).

## Recipients, actions and optional navigation

Selecting a Home Assistant person does not automatically determine their registered phone. Enter each exact `notify.mobile_app_*` action for the intended devices; no broadcast fallback is provided when this list is empty. Configure per-person automations if notification scopes differ, avoiding duplicate delivery to shared devices. Dashboard navigation is independent of the integration's public `warning_url` link.

The script's `notification_services`, `dashboard_path`, `source_entity`, `warning`, `warning_event`, `include_summary`, `include_safety_advice`, `include_image`, `replace_previous` and `test_mode` fields form the calling contract. See [Notification script reference](notification-template.md) for the detailed payload and tag behaviour.

## Validation and troubleshooting

Run offline checks from repository root:

```bash
npm ci
npm run check
python -m pip install -r tests/blueprints/requirements.txt
python -B -m unittest discover -s tests/blueprints -v
```

For lifecycle tests select **Clear warnings → New flood warning → Update flood warning → Renew flood unchanged → Change flood safety advice → New issue with safety advice** in the DEV selector. For icon validation select **Marine wind icon** and inspect the outgoing `data.notification_icon`. Check automation **and** script traces when troubleshooting: the automation decides *whether* to send; the script decides *how* to format/send. Offline Jinja tests are not proof of native HA/Android/iOS behaviour.

Report missing upstream warning fields or file storage problems to the [BoM integration](https://github.com/bremor/bureau_of_meteorology). Report filters, duplicate decisions, mobile payload or card rendering problems to BOM Alerts Companion. Never publish device IDs, actual phone destinations, signed media URLs or private live bulletins in issue reports.
