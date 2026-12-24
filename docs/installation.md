# Installation, integration setup and updates

[Project overview](../README.md) · [How the companion works with BoM](integration-compatibility.md) · [Card configuration](dashboard-card.md) · [Notification blueprints](../blueprints/README.md)

## 1. Configure the source integration

Install and configure [bremor/bureau_of_meteorology](https://github.com/bremor/bureau_of_meteorology) in Home Assistant first. The companion is **not** a replacement integration and has no BoM API configuration.

In **Settings → Devices & services → Bureau of Meteorology → Configure**, select the location and enable its **warnings sensor**. If supported by your installed V2 integration and you want extended text, enable **Warning Enrichment**. If you want local graphics, also enable **Cache Warning Images** and make sure Home Assistant has a configured media directory. These are upstream options; the companion cannot enable caching itself.

In **Developer Tools → States**, inspect the warnings sensor. It should have a count in `state` and a `warnings` list attribute. Optional `summary`, `icon`, `images`, `river_heights` etc. appear only when the integration supplies them. An unavailable sensor is not an all-clear.

## 2. Install the dashboard card

Use an available companion release through HACS (or its supported Home Assistant installation frontend), or install the compiled `bom-alerts-card.js` from the companion's release assets as a single JavaScript module resource.

For HACS custom repository installation:

1. Open HACS → **Custom repositories**, add `https://github.com/Astute4185/BOM-Alerts-Companion-for-Home-Assistant` as a **Dashboard** repository, and download a released version.
2. Refresh the Home Assistant frontend and add **BOM Alerts Card** to a dashboard.
3. Select the existing BoM warnings sensor; choose Summary or Detailed if you want graphics. Enable **Show warning graphics** and optionally change **Prefer cached images** (enabled by default).
4. Confirm that exactly **one** `bom-alerts-card.js` resource is registered. An older manual resource or browser cache can hide new editor options even after an update.

The compiled file is generated at `dist/bom-alerts-card.js` by `npm run build:card` in a developer checkout. Source TypeScript and blueprints do **not** need to be copied to the frontend resource directory.

Example card configuration:

```yaml
type: custom:bom-alerts-card
entity: sensor.YOUR_WARNINGS_SENSOR
mode: detailed
show_images: true
prefer_cached_images: true
```

The correct presentation property is `mode` (`badge`, `compact`, `summary` or `detailed`), not `presentation`. Compact/Badge do not display image galleries.

## 3. Optional mobile notifications

Follow [the blueprint guide](../blueprints/README.md) to import **both** the Monitor Warnings automation and Send Warning script from the **same companion release**. The blueprints are installed/re-imported **separately** from HACS card updates. Set actual `notify.mobile_app_*` device actions and test with the synthetic development data before enabling live delivery.

For new/updated notifications, the script forwards the icon from the integration's `warning.icon`. Resolved notifications use the check icon. Dashboard graphics can fall back online; mobile attachments use only local media and may be absent even if the card displays an online image. See the [integration compatibility guide](integration-compatibility.md).

## 4. Local images and custom media folders

For example:

```yaml
homeassistant:
  media_dirs:
    media: /mnt/metadata
```

The BoM integration can store files at `/mnt/metadata/bureau_of_meteorology/<entry-hash>/<content-hash>.png` and publish `local_url: /media/media/bureau_of_meteorology/...png`. This is **correct**, not a doubled-path bug. The card resolves it as a Home Assistant media source. Do **not** manually copy integration graphics to `/config/www`, rename the media identifier or modify the integration cache to suit the card.

If the HA Media browser can open the file but the card cannot, inspect the browser console, card build/resource, image visibility options, `media_source/resolve_media` request, and actual signed image fetch. Do not share `authSig` or device credentials when troubleshooting.

## 5. Update, rollback and troubleshooting

Back up dashboard configuration and existing blueprint instances before updating. Update the card from the desired companion release, verify that only one resource is loaded, and refresh the browser. Separately re-import both blueprint YAMLs, overwrite existing blueprint files if prompted, reload scripts/automations and review saved options. Do not assume an integration upgrade automatically updates the card or vice versa.

| Symptom | First check |
| --- | --- |
| No warnings or unexpected all-clear | State and `warnings` list of the actual integration sensor; `unavailable` is not clear. |
| Cached image absent | Integration options, `images[].local_url`, HA media browser permissions and configured `media_dirs`. |
| `local_url` starts `/media/media/` | Normal when the configured media key is `media`; do not rewrite it. |
| Online graphic fails | Browser CORS/BoM access policy; try the cached source. |
| No graphics or cached-image checkbox | Summary/Detailed mode, `show_images`, loaded JS build and duplicate resource registration. |
| Notification shows generic `i` icon | Update the script blueprint; inspect `warning.icon` and the script trace's `data.notification_icon`, then check mobile OS support. |
| Duplicate notifications | Overlapping automations, issue-time suppression settings, recovery resends and notification tags. |
| Named-place warning missing | Text matching does not infer towns within a district or polygon; exclusion overrides inclusion. |
| Mobile notification missing | Explicit device actions, script/automation traces and the Companion App registration. |

For bug reports, include companion release/build ID, BoM integration version, HA version and **redacted** sensor/sample traces. Sensor generation/cache defects belong upstream; card/automation/script defects belong in this companion project. See [release assurance](release-assurance.md) for remaining native tests.
