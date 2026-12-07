# Installation and updates

[Project overview](../README.md) · [Card configuration](dashboard-card.md) · [Notification blueprints](../blueprints/README.md)

## Requirements

- Home Assistant with HACS and an enabled warning sensor from the Bureau of Meteorology integration.
- A published release of BOM Alerts Companion containing `bom-alerts-card.js`.
- Optional: Home Assistant Companion App if using mobile notifications.

Basic warnings use the existing warning sensor; graphics, river observations and enriched bulletin sections depend on the fields supplied by the integration. A missing optional field is not an error. The minimum Home Assistant version for the card has not yet been verified. The blueprints have their own provisional compatibility baseline.

## Install from HACS

1. Open HACS, open its menu and choose **Custom repositories**.
2. Enter `https://github.com/Astute4185/BOM-Alerts-Companion-for-Home-Assistant` and choose **Dashboard**.
3. Add the repository and download an available release.
4. Refresh the frontend. Edit a dashboard, choose **Add card**, search for **BOM Alerts Card**, select the warning sensor, choose a presentation mode and save.

HACS manages the compiled JavaScript, not the notification blueprints. For the optional notifications, follow the [blueprint installation guide](../blueprints/README.md). No development harness, Bubble Card or YAML editing is required for ordinary installation.

## Migrate an existing manually installed card

Back up the dashboard configuration and record its old resource URL. Remove the old manually registered JavaScript module resource before enabling the HACS-managed resource. Do not remove the dashboard card configuration (`type: custom:bom-alerts-card`). Verify that exactly one resource is active, using the URL displayed by HACS. Keep a backup of the manual file until acceptance testing is complete. Refresh the browser and check the console for the reported card build ID.

## Update or roll back

Use HACS to download the desired released version. Back up dashboard configurations first, read release notes, and refresh the browser after updating. HACS may offer earlier releases for redownload. If no earlier release is available, restore the backed-up manual runtime and register its resource instead of the HACS resource. Never load both simultaneously.

Blueprint updates are separate: import or re-import both blueprints from the same tagged source version, review existing input values and test the automation before enabling it for production warnings. Existing automations and scripts should be backed up before changes. HACS does not upgrade them.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| HACS rejects the custom repository | Confirm it is public and a published release contains the exact `bom-alerts-card.js` filename. Ask the maintainer to repair the release, not to commit generated JavaScript. |
| Custom element doesn't exist | Verify HACS resource registration and refresh. Check for browser console errors. |
| Old card options appear | Confirm there is only one resource; hard-refresh or clear frontend cache. Record the console build ID. |
| Warning data unavailable | Check the source sensor state and its `warnings` attribute; inconsistent or unavailable data is not an all-clear. |
| No graphics or river table | Check that the integration provides the relevant canonical fields and that those features are enabled. Graphics require authenticated local media. |
| No mobile notification | Check blueprint configuration, device registration, person/user mapping, and the automation trace. Test with synthetic data. |
| Hidden card leaves space | Some dashboard wrappers retain empty space. Test the native layout or use a native conditional wrapper if appropriate. |

For issues, include the released version, console build ID, Home Assistant and BOM integration versions, and expected versus actual behaviour. Redact credentials, signed media URLs, personal information and restricted BOM content.

Always consult official warnings and relevant emergency authorities. This project is supplemental and does not guarantee delivery of emergency alerts.
