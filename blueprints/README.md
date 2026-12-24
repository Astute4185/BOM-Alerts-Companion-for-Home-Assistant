# Notification blueprints

[Back to project overview](../README.md)

The BOM Alerts Companion notification system consists of two native Home Assistant blueprints. The automation detects changes to the warning sensor and calls the reusable script to format and deliver notifications. Install both; the development harness and dashboard card are not required.

## Features

- GUI-configurable automation and reusable notification script blueprints.
- Detection of new, revised and resolved warnings, including revisions where the warning count remains unchanged.
- Independent notifications for multiple simultaneous warnings, with readable grouping by warning source.
- Compact, Standard and Detailed notification presentation presets.
- Configurable recipients, notification actions, warning type filters, named-place include/exclude filters and content preferences.
- Optional warning graphics, safety advice, issue times and expected next updates when supplied by the integration.
- Notification replacement, clearing and configurable resolved-warning notifications.
- Optional dashboard navigation when a notification is tapped.
- Optional additional Home Assistant actions for household-specific workflows.
- Synthetic test notifications and recovery handling when warning data becomes available again.

## Requirements

- A working Home Assistant installation with the [Bureau of Meteorology custom integration](https://github.com/bremor/bureau_of_meteorology), and an enabled warnings sensor.
- Home Assistant Companion App registered on each device that should receive mobile notifications.
- At least one Home Assistant person linked to a user account.
- Home Assistant 2025.1 or later is the provisional blueprint compatibility baseline; the full supported version range is still being validated.

Basic warning notifications work with the base warnings sensor. Extended text and images require the applicable BoM integration enrichment/cache options. The HACS dashboard card is optional; HACS does not install these blueprints. For ownership, media paths and icons, see the [integration compatibility guide](../docs/integration-compatibility.md).

## Installation

Normal notification setup is performed through the Home Assistant GUI. You do not need to create helpers or edit YAML for normal use.

### 1. Import the notification script blueprint

[![Open blueprint import in Home Assistant](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FAstute4185%2FBOM-Alerts-Companion-for-Home-Assistant%2Fblob%2Fmain%2Fblueprints%2Fscript%2FBOM.Alerts.Companion.Send.Warning.Script.yaml)

The button imports the current main-branch blueprint. For a reproducible installation, use the file URL from a published release tag instead.

Open [`blueprints/script/BOM.Alerts.Companion.Send.Warning.Script.yaml`](script/BOM.Alerts.Companion.Send.Warning.Script.yaml) in this repository and copy its GitHub file URL from the branch or release you want to install.

In Home Assistant:

1. Go to **Settings → Automations & scenes → Blueprints**.
2. Select **Import Blueprint**, paste the copied URL and import the blueprint.
3. Create a script from **BOM Alerts Companion — Send Warning (Script)**.
4. Give the script a name, such as `BOM Alert Notification`.
5. Select your preferred presentation preset, title prefix and notification namespace, then save.

The script is reusable across multiple notification automations. Both blueprints are part of **BOM Alerts Companion for Home Assistant**.

### 2. Import the notification automation blueprint

[![Open blueprint import in Home Assistant](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FAstute4185%2FBOM-Alerts-Companion-for-Home-Assistant%2Fblob%2Fmain%2Fblueprints%2Fautomation%2FBOM.Alerts.Companion.Monitor.Warnings.Automation.yaml)

Use the same release tag as the script when pinning versions.

Open [`blueprints/automation/BOM.Alerts.Companion.Monitor.Warnings.Automation.yaml`](automation/BOM.Alerts.Companion.Monitor.Warnings.Automation.yaml), copy its GitHub file URL and import it using the same process.

Create an automation from **BOM Alerts Companion — Monitor Warnings (Automation)** and configure the following fields.

| Setting | Configuration |
| --- | --- |
| BOM warnings sensor | Select the warnings sensor for your location. |
| BOM notification script | Select the script created in step 1. |
| Notification recipients | Select one or more people linked to Home Assistant user accounts. |
| Notification actions | Enter the exact Companion App notification actions for their devices. Optional if mobile delivery is not required. |
| Dashboard link | Optional relative dashboard/view path, e.g. `/dashboard-weather/warnings`. |

To find the notification actions, open **Developer tools → Actions** and search for `notify.mobile_app_`. Copy the exact action identifier for each intended phone or tablet, for example `notify.mobile_app_my_phone`.

Selecting a person does not automatically discover or verify ownership of their devices. Explicitly enter the correct actions for those people. Generic notification entities such as `notify.my_phone`, `notify.send_message` and broadcast services are not supported by this blueprint. If the actions list is blank, mobile delivery is skipped; it does not notify every device automatically.

To configure the dashboard link, open your desired dashboard view and copy its relative path from the browser address bar (without the server URL). When set, tapping the notification is intended to open that view in the Companion App. Verify the destination on each device. Leaving the link blank retains the Companion App's normal notification tap behaviour.

### 3. Send a test notification

Save the automation and choose **Run actions** from its menu. The automation sends a labelled synthetic notification to the configured devices without requiring an active weather warning.

Verify that it arrives on the intended devices, that tapping it opens the configured dashboard and that running the test again replaces the previous test notification.

## Configuration

### Notification presentation

| Preset | Content |
| --- | --- |
| Compact | Warning title and available summary. |
| Standard | Warning title, available summary, safety advice, timestamps and first usable graphic. |
| Detailed | Standard content plus available weather situation, details and validity information. |

Optional content is omitted when unavailable. Mobile operating systems may truncate long messages or display attachments and actions differently.

### Automation preferences

| Preference | Default |
| --- | --- |
| Notify on new warnings | On |
| Notify on revised warnings | On |
| Notify on resolved warnings | Off |
| Replace previous notification | On |
| Include summary | On |
| Include safety advice | On |
| Include graphic | On |
| Refresh when an image first becomes available | Off |
| Warning type filter | All (empty filter) |
| Require a new issue time for revised warning alerts | On (with substantive material-change detection) |
| Reconcile active warnings after restart or unavailable data | Off (opt in to resend after downtime) |
| Additional actions | None |

With the defaults, a new warning generates a notification; a revision of the same ID requires both changed issue time and material content to alert; removal from a valid warning list clears the corresponding tagged notification. Disable the new issue-time gate if same-issue corrections must alert, with the risk of duplicate notifications. Enabling resolved-warning notifications sends a resolved message instead. Disabling replacement can leave historical notifications that cannot be reliably cleared automatically.

Sensor unavailability or inconsistent data is not treated as an all-clear. Recovery resend is off by default in the beta to limit duplicate alerts. Enabling it can resend with the same replacement tags but does not guarantee silence or reliably clear warnings that disappeared while unavailable. With it off, new warnings during downtime may be missed.

For different household preferences, create one automation per person and reuse the notification script. Avoid assigning the same device to overlapping automations for the same source unless duplicate delivery is intended.

## Data compatibility

The companion consumes the BoM integration sensor's numeric count and `warnings` attribute. Each warning is tracked by its ID and supplied issue time. Optional enrichment fields are used only when present; the companion never fetches bulletin details independently. For a clear, the available sensor must have count zero and an empty warnings list. Invalid or unavailable data must not trigger a false resolution.

The implemented optional image contract uses one ordered `images` collection. The notification script uses the first image object (`images[0]`) with a safe HA media `local_url`, falling back to a legacy local `url` when no `local_url` is supplied. Remote BoM product URLs are not sent as mobile image attachments. The script checks URL safety, not whether the media file exists. The older POC fields `image_url` and `image_urls` are deliberately not supported. Older sensors can still produce text notifications.

New/updated mobile alerts use the valid integration-provided `warning.icon` directly; there is no type-derived icon fallback. Resolved notifications deliberately use `mdi:check-circle`; clear commands send no icon. Android/iOS display may differ. See [Data schema](../docs/data-schema.md) and [integration compatibility](../docs/integration-compatibility.md) for field and media contracts.

## Updating the blueprints

Re-import the updated blueprint from its original source URL and overwrite the existing blueprint when prompted. If you installed the YAML manually, replace the corresponding file under `blueprints/script/` or `blueprints/automation/` in your Home Assistant configuration directory. Reload scripts and automations as applicable, then run a synthetic notification to verify the update. Both production and development automations use the same notification script blueprint.

When updating from the old internal JSON group identifier to the readable group label, dismiss existing BOM notifications first. The replacement tags remain unchanged, but the group value has changed.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Missing `dashboard_path` or `notification_services` | Update both blueprints to the version that makes these inputs optional. |
| No test notification | Verify the selected person is linked to a user, and that at least one exact `notify.mobile_app_*` action is configured. Check the automation and script traces. |
| Wrong device receives notifications | Review the explicit list of notification actions. Person selection alone does not verify device ownership. |
| Dashboard does not open | Verify the relative view path and recipient access; leave the link blank if navigation is not required. |
| Warning graphic missing | Check `images[0].local_url`, the configured HA media identifier (`/media/media/` is valid), supported MIME and device access. Remote BoM URLs are not mobile attachments. |
| Notification icon differs from card | Check `warning.icon`, the updated script blueprint, the `data.notification_icon` trace and OS handling. |
| Resolved notification remains | Check whether Notify on resolved warnings is enabled. With it disabled and replacement enabled, resolved warnings should be cleared. |
| Group header contains an internal identifier | Update the notification script blueprint, reload scripts and dismiss old notifications before testing again. |
| Synthetic sensor cannot be selected | The production selector only accepts BOM integration sensors. Use the separate DEV automation and follow the development harness guide. |

## Development and validation

Use the [development harness](../dev/warning-harness/README.md) for repeatable lifecycle and image tests. The harness is not a prerequisite for normal notification use. Never modify a production BOM sensor to simulate warning events.

For developers, activate the Python environment described in [development setup](../docs/development.md) and run:

```bash
npm run format
npm run check
npm run test:coverage
python -B -m unittest discover -s tests/blueprints -v
npx prettier --check "dev/**/*.yaml"
```

The npm checks cover ESLint, Prettier, TypeScript and Node.js regression tests. Python tests check the YAML and Jinja templates using synthetic data. Native Home Assistant execution and mobile delivery must also be tested.

See the [notification script reference](../docs/notification-template.md) and [notification automation reference](../docs/notification-automation.md) for technical contracts and detailed test criteria.

## Known limitations

- Automatic person-to-device notification routing is not implemented. Explicit device actions must be configured and checked by the user.
- Recovery can repeat an alert; persistent cross-restart deduplication and missed-resolution tracking are not implemented.
- Image attachments require accessible, correctly configured Home Assistant media and the revised image schema. Image refresh is limited to the first usable image becoming available, not every change to the collection.
- Initial Android synthetic notification delivery and navigation have been exercised. Full lifecycle acceptance, the revised group header, image delivery and iOS behaviour still require confirmation.

For project-wide status and future features, see the [project README](../README.md).
