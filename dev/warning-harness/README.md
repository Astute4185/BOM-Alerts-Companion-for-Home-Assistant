# Development-only warning harness

This is a **synthetic companion test environment**, separate from the [upstream BoM integration](https://github.com/bremor/bureau_of_meteorology). It does not modify live sensors or retrieve live BoM warnings. Start with the [integration compatibility guide](../../docs/integration-compatibility.md) for production data ownership and image paths.

This harness exercises the existing notification script and automation through the real Home Assistant state-change lifecycle. It requires no live BOM data and never writes to the production warning sensor. It is not part of the end-user distribution. Keep it on the development branch or in the repository's `dev/` area only.

## Files

| File | Destination / use |
| --- | --- |
| `bom_alerts_dev.yaml` | HA configuration package |
| `bom-warning-notifications-dev.yaml` | Import as a separate automation blueprint |
| `dashboard.yaml` | Raw configuration of a new dedicated dashboard |
| `media/bom_alerts_dev/*.png` | Synthetic image files in HA's configured `local` media directory |

The package creates `input_select.bom_alerts_dev_scenario` and `sensor.bom_alerts_dev_warnings`. The latter exposes the warning count and nested `warnings` list. An unavailable scenario uses the template sensor's availability field, not a fake zero count. The helper restores its selected option across a restart, enabling controlled restart tests. Issue and expiry timestamps are fixed synthetic fixture values (January 2026), not current forecast times; they deliberately stay stable between scenarios. The response timestamp records the harness update time. The warnings are conspicuously marked TEST. v0.5 adds longer independently authored fictional text and placeholder `https://example.invalid/` warning and reference links (reserved non-resolving destinations, not official BOM links). The notification script may show an Official warning action for these placeholders; do not expect it to open a live page. The media files are generated synthetic fixtures, not BOM images.

## 1. Install the package

Use your actual HA configuration directory (inside a container this is typically `/config`; use the corresponding host bind mount when copying files). Back up configuration first. Disable the existing notification test automation if it is enabled; leave any real household warning automations unchanged.

Copy `bom_alerts_dev.yaml` to the configured packages directory, e.g. `/config/packages/bom_alerts_dev.yaml`. If you have not configured packages, add the following under the existing `homeassistant:` section of `configuration.yaml` (do not create a duplicate `homeassistant:` key):

```yaml
homeassistant:
  packages: !include_dir_named packages
```

If you already use packages, follow your existing include layout. With `!include_dir_merge_named`, place the supplied file contents beneath a package name rather than including it directly. Check configuration in Developer tools > YAML, or use your installation's usual configuration check, and restart Home Assistant only after validation succeeds.

In Developer tools > States, confirm that both expected entity IDs exist and the sensor is `0` with `warnings: []` after selecting **Clear warnings**. If Home Assistant assigned a suffixed entity ID due to a collision, do not rename a live entity; resolve the collision and make the test entities match the expected IDs before proceeding.

## 2. Install the image fixtures

Find the configured `local` media directory. With the default mapping, copy `media/bom_alerts_dev/` into `/media/` (the resulting directory is `/media/bom_alerts_dev/`, not `/config/www/`). In a container, copy to the host directory mounted at the configured media path. Check that HA can read the files. The expected URLs are `/media/local/bom_alerts_dev/frame1.png`, `frame2.png`, `frame3.png`, and the two SHA-256-prefix PNG files supplied for the new graphic change scenarios. Copy the two new files alongside the original assets when upgrading.

If your installation uses a custom media identifier instead of `local`, either use the existing mapping and adjust the media URLs in the package to match it (search ` /media/local/` or `/media/local/`), or configure a separate supported `local` mapping using your normal HA configuration process. Do not overwrite existing media mappings or directories. Use the Media browser to confirm that the images display. Do not use the image scenarios before this step succeeds. Text-only scenarios can be used without the assets.

**Custom media directories:** The synthetic fixture files must be placed under the configured Home Assistant media root. With `homeassistant.media_dirs: {media: /mnt/metadata}` they physically live in `/mnt/metadata/bom_alerts_dev/` and are served through `/media/media/bom_alerts_dev/`. Some existing synthetic fixtures are intentionally written using the default `/media/local/` URL: to run those unchanged, provide a corresponding `local` mapping or adapt only the synthetic fixture URLs. Do not move production BoM cache files or assume the card hardcodes `/media/local/`.

## v0.5 card testing upgrade

Replace only the existing `bom_alerts_dev.yaml` package, validate configuration and restart Home Assistant. Disable the DEV notification automation before selecting scenarios. The helper name, sensor identity, dropdown options, and image fixtures are unchanged. The package now includes paragraph-length flood, heatwave and thunderstorm content; the partial enrichment snapshot remains sparse. The heatwave image variants share identical text, so they still exercise image-only changes. The fixed historical dates remain intentional.

Install the v0.5 card using [dashboard-card.md](../../docs/dashboard-card.md), add a Detailed card with the development sensor, and reuse the existing scenario selector. For a fresh baseline select Clear warnings, then New flood warning. Test collapse/expand, independent warnings, content switches, missing fields and unavailable recovery. No new automation or media installation is needed for text-only card testing.


For v0.6 use the same package and all five existing synthetic PNG fixtures. Set the card to Detailed or Summary, enable warning graphics, and test Heatwave with graphics, Single heatwave graphic, First graphic missing, Middle graphic missing, Heatwave hashed graphic, Heatwave changed graphic, Restore flood and heatwave, Sensor unavailable and Clear warnings. Summary defaults to the first available image; Detailed defaults to a carousel. Use the Media browser to verify actual protected file access before troubleshooting the card. The dropdown scenarios for missing positions simulate upstream omissions, not HTTP failures. With DEV notifications disabled, temporarily rename only a synthetic fixture to exercise a download failure, restore it and press Retry graphics. No additional development package or notification blueprint is needed for this increment.

## 3. Set up the development dashboard

Create a **new** dashboard under Settings > Dashboards, name it BOM Alerts Development, and set its URL to `bom-alerts-dev`. Restrict the dashboard to appropriate test users if needed. Open the new dashboard, select Edit dashboard (take control if prompted), then the menu > Raw configuration editor. Replace the contents of this NEW dashboard only with `dashboard.yaml`. Save and exit editing.

The path is `/bom-alerts-dev/warnings`. The dashboard uses built-in Markdown, entities, button and grid cards. No HACS or Bubble Card is required. Each button selects one complete snapshot (not a cumulative modification). The helper dropdown can be used instead of the buttons. Confirm the sensor updates as you select different scenarios. Allow each automation trace to finish before moving to the next scenario.

## 4. Create the isolated automation

Import `bom-warning-notifications-dev.yaml` from your development branch (or copy it to a separate path in `/config/blueprints/automation/` and reload automations). It must appear as **BOM Alerts Companion — Monitor Warnings (DEV)**, not the original production blueprint. The development copy uses the production logic with a restricted selector and an additional runtime source guard. The offline parity test detects drift from the production blueprint.

Create a new script from the already-imported notification script blueprint, not a new script blueprint:

- Script name: BOM Alerts DEV Notification
- Presentation: Standard
- Title prefix: BOM TEST
- Notification namespace: bom-alerts-dev

Create a new automation from the DEV automation blueprint:

- Automation name: BOM Alerts DEV Lifecycle
- Synthetic test warnings sensor: `sensor.bom_alerts_dev_warnings`
- Notification script: BOM Alerts DEV Notification
- People: only your own linked person
- Notification actions: only your own known `notify.mobile_app_*` action
- Dashboard link: `/bom-alerts-dev/warnings`
- Refresh when an image first becomes available: On
- Notify on resolved warnings: Off
- Replace previous notification: On
- Additional actions: empty
- Other options: defaults

Before enabling the DEV automation, select Clear warnings. If the automation was enabled automatically when created, disable it until configuration is verified. The separate source entity and namespace isolate development notification tags from live warning notifications. **Do not press Run actions to simulate lifecycle changes**: that path runs the existing standalone synthetic notification test. Select a dashboard scenario to produce actual sensor state/attribute changes.

## 5. Lifecycle acceptance checklist

Follow the scenarios in this order; each should complete before the next selection. Check the sensor state, phone, and automation trace. This table describes expected results, not completed HA testing.

| Step | Dashboard scenario | State | Expected notification behaviour |
| --- | --- | --- | --- |
| 1 | Clear warnings | 0 | Baseline; no new message |
| 2 | New flood warning | 1 | New TEST flood warning |
| 3 | Update flood warning | 1 | Existing flood notification replaced; revised issue time |
| 4 | Repeat unchanged flood | 1 | Attribute-only change; no new message |
| 5 | Add heatwave warning | 2 | New heatwave notification without an image; flood unchanged |
| 6 | Heatwave with graphics | 2 | Existing heatwave notification refreshed with frame 1, if image refresh enabled |
| 7 | First graphic missing | 2 | No automatic notification; first available image now sequence 2 |
| 8 | Middle graphic missing | 2 | No automatic notification; collection contains sequences 1 and 3 |
| 9 | Heatwave with graphics | 2 | No automatic notification; sequence 2 recovered |
| 10 | Resolve flood - keep heatwave | 1 | Flood notification cleared; heatwave remains |
| 11 | Clear warnings | 0 | Heatwave notification cleared |
| 12 | Partial enrichment | 1 | Base flood warning still delivered despite missing enrichment |
| 13 | Clear warnings | 0 | Flood cleared |
| 14 | Severe thunderstorm | 1 | New alternate warning type |
| 15 | Clear warnings | 0 | Thunderstorm cleared |
| 16 | Restore flood and heatwave | 2 | Two new warnings, with heatwave graphic |
| 17 | Sensor unavailable | unavailable | No notifications cleared; not an all-clear |
| 18 | Restore flood and heatwave | 2 | Reconciliation resends both with same tags if enabled |
| 19 | Clear warnings | 0 | Both notifications cleared |

For the single-image and first-available-image cases, start at Clear warnings, select Add heatwave warning, then Single heatwave graphic or First graphic missing. Confirm frame 1 or frame 2, respectively, is attached. Clear warnings between the two tests. The first-image refresh option applies only on the transition from no usable image to a usable image. Material-change mode can also detect changed content hashes at matching positions when the upstream filename convention is used. It does not resend merely because a later frame recovers or the first available position changes. Verify that tapping the notification opens the dev dashboard. On mobile, expand the notification to see the image. If an image does not render, inspect media serving and the notification script trace before modifying the automation.

Optional restart case: from Clear warnings, choose Restore flood and heatwave, ensure the notifications exist, then restart HA during an appropriate test window. The helper restores its last option; with reconciliation enabled, the same tags should be reused, although repeated alerts are possible. Exact deduplication and offline resolutions remain unsupported. Clear warnings before removing the harness. If tags are not cleared on your platform, dismiss the test notifications manually. To test resolved-message mode, switch the dev automation's resolved setting on and repeat the flood-to-clear transition.

### Material-change and exclusion acceptance tests

Upgrade the DEV blueprint and package, copy the two new hashed PNG fixtures into the existing media directory, and update the optional dashboard if used. Validate configuration and restart HA to reload the package. Keep the DEV automation pointed at the same synthetic sensor. Use the dropdown or Developer tools > Actions, changing `option` for each step:

```yaml
action: input_select.select_option
target:
  entity_id: input_select.bom_alerts_dev_scenario
data:
  option: Clear warnings
```

Use default material-change settings, first-image refresh enabled and no exclusions initially. Complete each sequence before the next.

| Select these scenarios in order | Expected |
| --- | --- |
| Clear warnings → New flood warning → Update flood warning → Renew flood unchanged → Change flood safety advice → New issue with safety advice | New, revised, no alerts for the renewal or same-issue correction, then revised on the new issue with substantive safety change |
| Clear warnings → Add heatwave warning → Heatwave with graphics → Heatwave hashed graphic → Heatwave changed graphic | Two new notifications, optional first graphic refresh, no update on the same-issue graphic change by default; turn issue-time gate off to test material graphic alerts |
| Clear warnings; disable suppression; New flood warning → Update flood warning → Renew flood unchanged | New and two revised notifications; restore suppression afterwards |
| Clear warnings; exclude `heatwave_warning`; Restore flood and heatwave → Clear warnings | Only flood notification, then flood clear; no heatwave delivery or resolution; both still present on sensor before clear |

The optional dashboard has buttons for all four new snapshots. Use the helper dropdown if you do not update the dashboard. Remove the exclusion and clear warnings after testing. The beta also requires changed issue time for revised notifications by default. `Change flood safety advice` holds the same issue time on purpose and must not alert until the gate is disabled. `New issue with safety advice` advances the issue timestamp and changes safety text. To test recovery duplicates, opt in to restart/unavailable reconciliation; it is off by default. The original flood update still alerts because both issue timestamp and summary change. These are expected runtime outcomes, not completed device tests.

## 6. Local tests and CI

From the companion repository root with the existing virtual environment activated:

```bash
python -B -m unittest discover -s tests/blueprints -v
npm run check
```

The new tests exercise the actual package templates, dashboard targets, development blueprint parity, lifecycle transitions, image selection, recovery and image file signatures. Existing blueprint CI discovers these tests without a workflow change. The offline renderer is not a HA execution engine. Complete the native setup and mobile tests before merging the notification feature PR.

If the production blueprint changes, rebase the development copy on it, preserving only the DEV name/description, sensor selector and initial runtime guard. Re-run the parity test. Do not modify the production blueprint to allow a synthetic sensor.

## 7. Cleanup

Select Clear warnings while the DEV automation is still enabled (if the last snapshot is unavailable, restore it first). Wait for clearing to complete, disable/delete the DEV automation, and remove only the development script, dashboard, development blueprint, package and media directory if no longer needed. Validate configuration before restarting to remove the synthetic entities. Do not delete the production script, production blueprint, live BOM sensor or existing media configuration. The package can be retained for subsequent dashboard development; leave the dev automation disabled and scenario clear when not testing.

## References

- https://www.home-assistant.io/docs/configuration/packages/
- https://www.home-assistant.io/integrations/template/
- https://www.home-assistant.io/integrations/input_select/
- https://www.home-assistant.io/dashboards/actions/
- https://www.home-assistant.io/docs/blueprint/selectors/
- https://companion.home-assistant.io/docs/notifications/notification-attachments/

### Cancellation replay

Install the updated package, dashboard, DEV monitor and notification script together. Validate configuration before restarting for the package change. Use only the test phone. With replacement enabled, select Clear warnings, then Cancelled heatwave only: no alert. Select Resolve flood - keep heatwave: one new heatwave alert. Select Cancelled heatwave only again: the heatwave tag is cleared, even when resolved notifications are enabled. Select Clear warnings: no additional notification. Select Partial heatwave cancellation: the heatwave remains eligible. From Clear warnings, select Flood and cancelled heatwave: only the flood alert is delivered. The cancelled-only source count is deliberately 1. The corrected dashboard card hides that snapshot if Hide when no warnings are active is enabled.

## v0.7 card schema and source-preference scenarios

The updated package/dashboard add three card-focused scenarios without changing the existing
helper/sensor IDs or notification blueprint:

- **Dual-source graphics (cached)**: both `url` and `local_url` refer to different supplied
  synthetic HA media files (frame 2 and frame 1 respectively). With **Prefer cached images**
  enabled (default), the card shows frame 1. Disable it to show frame 2. The primary URL
  is intentionally local in this *offline development case*; production uses a BoM product URL.
- **Dual-source graphics (missing cache)**: the local cached path is deliberately missing,
  so the card should show frame 2 regardless of preference. No extra asset is needed.
- **Mixed-area cancellation issue**: `issue_type: Cancel`, `phase: cancelled`, and
  `severity_code: [CAN, SEV]` must *not* hide the card; this scenario isolates the card's
  list/display policy from the DEV notification blueprint's own cancellation policy.

All new scenarios are labelled TEST and use only local media or reserved `example.invalid`
reference links. Browser/Node tests use a synthetic current-schema BoM `url` and mock network
requests; **no live BoM product requests** are made by the test suites. The existing dashboard
raw configuration must be updated to expose the new buttons. For card testing, turn off the
DEV notification automation and use Summary or Detailed mode with warning graphics enabled.
To verify that a source failure falls back correctly, temporarily rename only a test PNG
and restore it after selecting Retry graphics.

### Beta duplicate suppression acceptance (v1.2.0-beta.1)

Use the new **Require a new issue time for revised warning alerts** toggle (on by default)
and leave **Suppress unchanged warning renewals** on. Run **New flood warning →
Update flood warning** (one revised alert), then **Renew flood unchanged → Change flood
safety advice** (no additional alert), then **New issue with safety advice** (one
revised alert). Turn the issue-time gate off and repeat **Renew flood unchanged →
Change flood safety advice** to confirm the deliberate same-issue correction option.
With the recovery toggle off, **Sensor unavailable → Restore flood and heatwave**
and an HA restart should not resend active alerts. Turn it on only to verify the
expected catch-up resends. Check that the current image schema attaches `local_url`
in the cached image case. The missing-cache fixture intentionally points at an
absent file: the script cannot detect missing files in templates, so native HA/mobile
rendering remains a separate acceptance gate.


## v1.2.0-beta.2 named-location test cases

Three further dropdown options are supplied: **Location filter - mixed places** (Noosa
Heads/Maroochydore, Gympie, and a district-only warning), **Location filter - exclusion
change** (the same coastal product ID now explicitly also mentions Gympie), and
**Location filter - generic district** (no town names). They require no new image assets.

In the card editor set **Include locations** to `Noosa Heads` and **Exclude locations**
to `Gympie`. The mixed-places scenario displays only the coastal warning; the exclusion
change shows no matching warnings because the entire coastal bulletin now mentions an
excluded place. The generic district is suppressed by the include rule. Clear both lists to
restore unfiltered display. The production and DEV automation blueprints have the same
location filtering logic; run the DEV automation only with an explicitly configured test
phone. The DEV blueprint retains its isolated-sensor guard.

## Notification icon regression

Select **Marine wind icon** in the DEV dashboard after selecting **Clear warnings**.
The synthetic sensor exposes `type: marine_wind_warning` and `icon: mdi:weather-windy`.
With **Use warning-specific icons** enabled in the notification script, the mobile
notification should request `notification_icon: mdi:weather-windy` instead of
the generic alert icon. The blueprint test exercises the actual script template;
mobile OS rendering must still be verified in Home Assistant.

Reload the updated script blueprint and any affected script instance before testing.
No production sensor, integration or media directory changes are required.
