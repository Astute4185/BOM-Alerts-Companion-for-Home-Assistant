# BOM Alerts Companion — v1.2.0-beta.1 notification automation

This blueprint connects the included notification script to one BOM warnings sensor. It does not require a custom dashboard card, another integration, YAML editing, polling, or an additional helper entity. It is compatible with base warnings and optional enrichment, using only `images` for graphics.

## GUI installation

1. Import `blueprints/script/BOM.Alerts.Companion.Send.Warning.Script.yaml` and create a script from **BOM Alerts Companion — Send Warning (Script)**. Choose the presentation preset and optional prefix/namespace. If you already installed v0.2, reuse that script.
2. Open the committed `blueprints/automation/BOM.Alerts.Companion.Monitor.Warnings.Automation.yaml` on GitHub and copy its file URL. In Home Assistant go to **Settings → Automations & scenes → Blueprints → Import Blueprint** and paste the URL. The file must be reachable from your instance. For a local install, place the file under `config/blueprints/automation/ha-bom-alerts-extended/` and reload automations.
3. Create an automation from **BOM Alerts Companion — Monitor Warnings (Automation)**. Select the BOM warnings sensor (the numeric warning count with a `warnings` attribute) and your previously created notification script.
4. Select the recipient people. They must be linked to their actual HA login accounts under **Settings → People**. Home Assistant does not expose a reliable blueprint-only mapping from a user account to its rich Companion notification action across the supported versions. For mobile delivery, enter the exact `notify.mobile_app_…` actions for the selected people in the next field, one entry per phone or tablet. Leave the field empty to skip mobile delivery. You can find the identifiers in **Developer tools → Actions**. Do not enter `notify.notify`, notify groups or a guessed device name. This is an explicit, administrator-maintained mapping; it is not an ownership check.
5. Optionally set the **Dashboard link** to the path of your actual dashboard/view (copy from the address bar, excluding the server URL), for example `/dashboard-weather/warnings`. For a Bubble pop-up, a simple fragment such as `/dashboard-weather/warnings#bom` is accepted. Every recipient must have access to the destination. The dashboard does not need the custom BOM card or Bubble Card. If blank, no custom navigation or View warnings button is included.
6. Leave the collapsed notification preferences at their defaults or adjust as required. Save the automation. Open its menu and select **Run actions** to send a synthetic test notification. Check that it reaches exactly the intended devices. If a dashboard link is configured, tap the body and View warnings action and verify both open the intended page. Otherwise verify normal app tap behaviour. Repeat on Android and iOS where applicable. Synthetic notifications do not run live additional actions or change warning lifecycle state.

For separate recipient preferences, create one automation per person using the same notification script. Each automation may contain several devices for that person. Multiple people can also share one automation with a collective explicit list of their destinations. Duplicate destinations are removed within each run; do not assign the same device to multiple automations monitoring the same source unless duplicate delivery is intended. If a user has no eligible notification action, leave them out until they have a working Companion App registration. An empty mapping skips mobile delivery; live additional actions can still run, and manual synthetic tests stop without sending. An unlinked selected person still stops the run with a trace error. There is no broadcast fallback. Renamed or removed mobile actions require updating the mapping. An incorrectly entered but existing action could target the wrong phone, so the synthetic delivery test is mandatory. No presence/location filter is applied to selected people.

## Defaults and preferences

| Setting | Default |
| --- | --- |
| Notification actions | Empty (no mobile delivery) |
| Dashboard link | Empty (normal Companion App tap behaviour) |
| Notify new | On |
| Notify revised | On |
| Suppress unchanged warning renewals | On; compare material content instead of issue time alone |
| Require a new issue time for revised warning alerts | On; require both changed issue timestamp and material content |
| Notify on river observation changes | Off; matching gauge height, unit or tendency |
| Notify on expiry time changes | Off |
| Notify on changed warning graphics | On; matching sequence with content-hash filenames only |
| Notify resolved | Off (clear tagged notifications instead) |
| Replace previous | On |
| Include summary, safety advice, image | On |
| Refresh on first usable image | Off; requires updated notifications, image inclusion and replacement |
| Only notify for these warning types (optional) | Empty (all types); existing exact-match inclusion filter |
| Exclude these warning types | Empty (exclude nothing); exact-match multi-select with custom entries |
| Reconcile after restart/unavailable data | Off; opt in to recovery catch-up (may repeat alerts) |
| Additional actions | None; runs after each requested live notification except clear |

When a dashboard link is configured, the notification script supplies both Android `clickAction` and iOS `url` from that link and sets a stable per-source/per-warning tag when replacement is enabled. Changing the path affects subsequent sends. Existing delivered notifications retain their old destination until updated or cleared. A notification request is not confirmation of receipt. Additional custom actions run after the script call (or independently if mobile delivery is skipped), not after confirmed device delivery; keep them short and handle their own failures.

## Lifecycle and recovery

A state trigger without `from`/`to` watches attribute changes even when the numeric warning count stays the same. Compare the trigger's actual before and after snapshots, not a later live sensor read. A usable snapshot must have a nonnegative integer state, a matching warnings array, and unique nonempty warning IDs. Reject a malformed snapshot as a whole rather than inferring resolution. A zero count without a valid empty warnings array is not an all-clear. The blueprint uses one queued execution path to preserve transitions up to its queue limit of 50 runs.

- A newly present eligible ID triggers new. With suppression and the new issue-time gate enabled, an existing eligible ID triggers updated only when material content **and** nonempty `issue_time` both change, with the new timestamp strictly later than the previous timestamp. Invalid, equivalent or backwards-moving timestamps are not treated as new revisions. Turn the issue-time gate off to allow material corrections within the same bulletin; disable suppression entirely to alert on every changed nonempty issue time even when content is unchanged. The independent opt-in first usable image refresh still works, subject to its existing delivery preferences.
- Explicit product cancellations (`issue_type: Cancel`, warning-level `phase: cancelled`, or a nonempty severity array consisting exclusively of `CAN`) are ineligible for alert delivery. An eligible-to-cancelled transition clears the existing tag if replacement is enabled; it does not send a resolved alert or run additional actions. A subsequently removed cancellation bulletin does not generate another event. Mixed cancellation and other severity codes remain eligible even if the mapped phase or issue type indicates cancellation; whole-product cancellation cannot be inferred from a mixed severity array. Final warnings remain eligible unless explicitly cancelled. This is notification filtering, not a modification of the authoritative source list.
- A missing ID in two valid consecutive snapshots triggers resolved when enabled, or a tag clear when replacement is enabled. When neither is enabled, take no action; historical untagged notifications cannot be reliably cleared. Expiry or phase alone does not imply resolution.
- Unavailable, unknown, inconsistent or malformed snapshots never generate a resolution or clear. On recovery from an unusable prior snapshot, or after Home Assistant startup, resending active warnings is **disabled by default** in this beta to reduce duplicates. Enable reconciliation to catch active warnings after downtime, at the cost of possible repeat audible alerts; stable tags replace notification cards but do not silence delivery. With reconciliation off, newly active warnings during downtime may be missed until a subsequent valid update. A warning that disappeared during an invalid gap cannot be safely identified or cleared with this stateless approach. Check the dashboard for current state and dismiss stale notifications manually. Persistent cross-restart tracking, exact delivery deduplication and clearing missed resolutions are deferred, not guaranteed.
- A manual Run actions invocation sends a clearly labelled isolated synthetic test through v0.2, never a live warning. Use the script directly with test mode and event `clear` to remove the test notification.

## Material change detection

By default, the automation compares the same warning ID in consecutive usable snapshots. It compares `type`, `title`, `short_title`, `state`, `warning_group_type`, optional `area_id`, `summary`, `weather_situation`, `details` and `safety_advice`. Whitespace is collapsed before comparison; this is literal text comparison, not semantic analysis. A change in any comparable field is material, but the default update gate also requires a change in `issue_time` for the same warning ID. The issue timestamp alone does not make a change material. Phase, warning number, next issue, validity-period wording, response timestamp and enrichment status are not themselves material changes. Expiry time is opt-in. River observations are opt-in: compare numeric height, unit and tendency for matching gauge locations, ignoring observation time, row order and added/missing gauges. Official/reference links are not compared.

To avoid alerts caused only by transient enrichment failures or recovery, text fields are compared only when both snapshots contain nonempty strings. Consequently, the first appearance, disappearance, or recovery of optional text is not itself treated as a material change. A new safety instruction in a previously absent field, or a change during a gap in enrichment, may be missed. The automation cannot distinguish a genuine deletion from incomplete data. For same-issue safety corrections, disable **Require a new issue time for revised warning alerts**; this increases the risk of duplicate notifications from changing enrichment. To alert on every new issue time regardless of content, turn **Suppress unchanged warning renewals** off. The independent first-image refresh setting still works when enabled. Do not use these notifications as the sole source of official emergency warnings. Text embedded with a new timestamp or administrative wording can still differ and cause an alert.

### Graphics

The current integration cache uses full lowercase 64-character SHA-256 filenames; the automation also accepts the earlier 16-character prefix fixtures for backwards compatibility. Only safe local `/media/` PNG, JPEG or GIF paths from `local_url` (or a legacy local `url`) participate in hash comparison. Online BoM `url` is never forwarded to mobile image attachments. Matching positive integer sequence positions with different recognized hashes trigger one update. Full paths, metadata, and collection order do not affect hash comparisons. Legacy filenames, missing/added positions and recovery of unavailable graphics are not evidence of a change; the independent first-image refresh setting covers no-image to usable-image transitions. This also means a changed graphic that was absent in the immediately preceding snapshot cannot be detected by hash comparison. Changes in compression or embedded metadata can alter a hash without visible changes. A filename is not cryptographic proof of content; this relies on the upstream producer implementing the agreed convention. Until then, legacy images do not participate in hash comparisons. The optional graphic change setting is independent of whether attachments are included. It applies only in material-change mode.

### Warning type exclusions

In **Notification preferences → Exclude these warning types**, choose a known type or enter the exact `type` string from the warning sensor (e.g. `heatwave_warning`). The dropdown lists the three types verified in the repository fixtures; other values can be entered manually. Both filters use exact, case-sensitive matching. An empty inclusion list means all types, while an empty exclusion list means exclude none. Exclusion always wins when both lists contain the same type. Excluded types do not trigger new, updated or resolved notifications or additional actions, including on recovery. If an existing warning ID changes from an eligible type to an excluded type, clear its prior tag when replacement is enabled, without claiming it has resolved. An excluded-to-eligible type transition is treated as new. Changing filter settings does not itself clear previous notifications or replay currently active warnings: dismiss stale notifications manually if necessary. The manual synthetic delivery test deliberately bypasses type filtering. The warning sensor and dashboard remain unfiltered.

## Local tests (Bash)

No new dependencies; the package version and npm lockfile are synchronized for the beta. Activate the virtual environment from v0.2 and run all existing checks:

```bash
source .local/venv/bin/activate
python -B -m unittest discover -s tests/blueprints -v
npm run format
npm run check
```

On Windows Git Bash the activation path is `.local/venv/Scripts/activate`. If not already installed, run `python -m pip install -r tests/blueprints/requirements.txt` inside the environment. Both existing CI workflows automatically include the new tests; no workflow change is necessary.

The offline tests parse the actual YAML, render its Jinja templates with a small HA helper stub, and pass the resulting script arguments through the actual v0.2 notification templates. They cover identity/revision detection, multiple warnings, filters, invalid snapshots, restart/recovery, image refresh, explicit recipients, manual test isolation and tap links. They do not emulate the HA automation engine or prove actual delivery, device ownership, blueprint import, notification actions or platform navigation.

## Native runtime release checklist

- Import both blueprints and create the script and automation via the GUI on the supported HA version. Verify selectors, collapsed input section, script invocation and trace. The declared minimum HA 2025.1.0 remains provisional until tested.
- Use a synthetic warning sensor in an isolated test configuration to exercise zero/one/multiple warnings, a revision with unchanged count, resolution, unavailable data and recovery. Use the supplied DEV blueprint and synthetic package for that purpose; do not change the production selector. No live BOM data is required.
- Confirm one user with multiple phones, multiple users, missing/unlinked users, empty destination list, invalid actions and duplicate actions. Verify the explicit mapping using the actual recipients' devices. Inspect traces and logs for delivery failures; validate no generic broadcast.
- Verify native dashboard and optional Bubble fragment tap navigation on Android/iOS, with the recipient's actual permissions. Test both body tap and View warnings, changing the configured path, rich image attachment, replacement and clearing.
- Restart HA while a warning is active; confirm the documented reconciliation behaviour. Test rapid updates and inspect queue traces.
- Run both GitHub Actions workflows. Keep live bulletin access and media distribution subject to the upstream permission and runtime release gates.

## References

- [Blueprint selectors](https://www.home-assistant.io/docs/blueprint/selectors/)
- [Person integration](https://www.home-assistant.io/integrations/person/)
- [Home Assistant state triggers](https://www.home-assistant.io/docs/automation/trigger/)
- [Companion notification actions](https://companion.home-assistant.io/docs/notifications/notifications-basic/)
- [HA architecture discussion on notifying people](https://github.com/home-assistant/architecture/discussions/1552)
- [Notification script contract](notification-template.md)


## Named-place filtering (v1.2.0-beta.2)

The Monitor Warnings automation's **Notification preferences** include two optional
multiple-text inputs: **Include place names** and **Exclude place names**. Enter one place
name per entry. Both lists empty retains previous notification behaviour. At least one
included name is required when the include list is populated. Any excluded name overrides
an included match and suppresses the **whole warning bulletin**, including all its towns.

Matching uses case-insensitive whole-word/phrase detection in `title`, `sub_title`,
`area_summary`, `summary`, `details`, and `river_heights[].location` (including null-safe
handling). Neither state/district codes nor spatial coordinates/polygons are expanded into
town names. Therefore a district warning can be excluded accidentally if its text does not
mention your chosen suburb. Do not rely on this textual filter for comprehensive safety
coverage; keep the official BoM warnings and other emergency channels available.

Filtering is applied to both the previous and current valid snapshots **before** computing
new, updated or resolved notification events. When a warning moves out of scope, an existing
tagged notification is cleared (when replacement is enabled). If it moves back into scope,
it is treated as new. The automation's manual synthetic **Run actions** test remains
unfiltered. There is no durable delivered-warning history or cross-automation deduplication.

To exercise this in the DEV monitoring blueprint, configure `Noosa Heads` for inclusion and
`Gympie` for exclusion, then switch the development selector from **Clear warnings** to
**Location filter - mixed places** to **Location filter - exclusion change**, and back.
The first should notify for the coastal bulletin only; the change should clear it when
Gympie is added to its area summary. Turn off the DEV automation before testing a real
sensor; do not send test notifications to emergency services or real recipients unintentionally.

## Warning-specific notification icons

When **Use warning-specific icons** is enabled (the default), the notification
script passes the `icon` supplied by the BoM warning sensor through to
`data.notification_icon` for new and updated warnings. For example, a marine
wind warning with `icon: mdi:weather-windy` sends that exact icon. It does not
recalculate an icon from the warning type.

If `icon` is missing or is not a valid Material Design Icon identifier, the
custom notification icon is omitted. Resolved notifications use
`mdi:check-circle` and clear actions carry no icon. Notification colours remain
separately configurable and can still use the warning type to select a colour.

Android and iOS render notification icons differently; the final visual result
depends on the Companion App and operating system. The development harness
contains a **Marine wind icon** scenario for validating the forwarded payload.
