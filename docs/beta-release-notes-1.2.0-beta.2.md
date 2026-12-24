# v1.2.0-beta.2 — named-location filtering and integration-driven notification icons

**Status:** beta testing; not validated against a native HA/mobile runtime.

This release builds on v1.2.0-beta.1 and adds optional per-card and per-automation
**include_locations** / **exclude_locations** lists. Both are empty by default,
so installations retain previous behaviour. Excluded names take priority over included
names. Matching uses case-insensitive word/phrase boundaries in supplied location-related
warning text only, not a spatial geometry/point-in-polygon check.

The card editor offers two multiline fields in every presentation mode. Valid warning
snapshots with no matches display a distinct scope message. The monitor automation applies
the same matching rules to old and new warning snapshots, including clear/new transitions
when a warning leaves or enters scope. The standalone notification script also forwards valid `warning.icon` values from the BoM integration on new/updated alerts, rather than maintaining a separate type-to-icon fallback. Resolved alerts retain `mdi:check-circle`; clear commands include no icon. Notification colours remain independently configurable.
The BoM integration is unchanged, including image storage and media-source handling. For instance, an integration `local_url` beginning `/media/media/` is valid when `media` is the HA media directory identifier; the companion does not require `/media/local/`. See [integration compatibility](integration-compatibility.md).

Development package and dashboard: three synthetic named-location scenarios and a marine-icon regression case, expanded
card/automation regression coverage. Tests use synthetic text and do not call the BoM API.

**Caveat:** A regional warning may cover a selected town without naming it. An excluded
place named in a multi-location bulletin suppresses the entire bulletin. Do not substitute
this filter for official warning channels. Test on a synthetic sensor before enabling mobile
delivery. Full native Home Assistant verification remains required.

**Release:** `v1.2.0-beta.2` (new tag after merger and full CI; do not overwrite beta.1).
