# BOM Alerts Extended — v0.3 notification automation

This blueprint connects the v0.2 notification script to one BOM warnings sensor. It does not require a custom dashboard card, another integration, YAML editing, polling, or an additional helper entity. It is compatible with base warnings and optional enrichment, using only `images` for graphics.

## GUI installation

1. Import `blueprints/script/bom-warning-notification.yaml` and create a script from **BOM Alerts Extended — Notification**. Choose the presentation preset and optional prefix/namespace. If you already installed v0.2, reuse that script.
2. Open the committed `blueprints/automation/bom-warning-notifications.yaml` on GitHub and copy its file URL. In Home Assistant go to **Settings → Automations & scenes → Blueprints → Import Blueprint** and paste the URL. The file must be reachable from your instance. For a local install, place the file under `config/blueprints/automation/ha-bom-alerts-extended/` and reload automations.
3. Create an automation from **BOM Alerts Extended — Notification Automation**. Select the BOM warnings sensor (the numeric warning count with a `warnings` attribute) and your previously created notification script.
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
| Notify resolved | Off (clear tagged notifications instead) |
| Replace previous | On |
| Include summary, safety advice, image | On |
| Refresh on first usable image | Off; requires updated notifications, image inclusion and replacement |
| Warning type filter | Empty (all types); exact BOM type strings |
| Reconcile after restart/unavailable data | On |
| Additional actions | None; runs after each requested live notification except clear |

When a dashboard link is configured, the notification script supplies both Android `clickAction` and iOS `url` from that link and sets a stable per-source/per-warning tag when replacement is enabled. Changing the path affects subsequent sends. Existing delivered notifications retain their old destination until updated or cleared. A notification request is not confirmation of receipt. Additional custom actions run after the script call (or independently if mobile delivery is skipped), not after confirmed device delivery; keep them short and handle their own failures.

## Lifecycle and recovery

A state trigger without `from`/`to` watches attribute changes even when the numeric warning count stays the same. Compare the trigger's actual before and after snapshots, not a later live sensor read. A usable snapshot must have a nonnegative integer state, a matching warnings array, and unique nonempty warning IDs. Reject a malformed snapshot as a whole rather than inferring resolution. A zero count without a valid empty warnings array is not an all-clear. The blueprint uses one queued execution path to preserve transitions up to its queue limit of 50 runs.

- A newly present ID triggers new; an existing ID with a different nonempty `issue_time` triggers updated. Missing issue time does not imply an update. Same revision and text-only enrichment changes do not send duplicates. An opt-in first usable image refresh can update an unchanged revision with the same tag.
- A missing ID in two valid consecutive snapshots triggers resolved when enabled, or a tag clear when replacement is enabled. When neither is enabled, take no action; historical untagged notifications cannot be reliably cleared. Expiry or phase alone does not imply resolution.
- Unavailable, unknown, inconsistent or malformed snapshots never generate a resolution or clear. On recovery from an unusable prior snapshot, the default is to resend active warnings as new. The startup trigger also reconciles current valid active warnings. This can produce an additional alert around startup or recovery; stable tags replace notification cards, not necessarily audible alerts. Turn reconciliation off to avoid those repeats, accepting that warnings received while offline might be missed until a subsequent valid change. A warning that disappeared during an invalid gap cannot be safely identified or cleared with this stateless approach. Check the dashboard for current state and dismiss stale notifications manually. Persistent cross-restart tracking, exact delivery deduplication and clearing missed resolutions are deferred, not guaranteed.
- A manual Run actions invocation sends a clearly labelled isolated synthetic test through v0.2, never a live warning. Use the script directly with test mode and event `clear` to remove the test notification.

## Local tests (Bash)

No new dependencies or lockfile change. Activate the virtual environment from v0.2 and run all existing checks:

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
- Use a synthetic warning sensor in an isolated test configuration to exercise zero/one/multiple warnings, a revision with unchanged count, resolution, unavailable data and recovery. For that purpose, temporarily remove the integration filter from a development-only copy of the automation blueprint (do not publish or change the production selector). No live BOM data is required.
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
