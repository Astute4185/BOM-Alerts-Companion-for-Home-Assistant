"""Exercise the actual automation templates and the existing notification payload.

This is offline validation, not a Home Assistant execution engine.
"""

import json
import re
import unittest
from datetime import datetime, timezone
from pathlib import Path

import yaml
from jinja2 import StrictUndefined
from jinja2.nativetypes import NativeEnvironment
from jinja2.sandbox import ImmutableSandboxedEnvironment

from test_notification import BlueprintLoader, ENV as NOTIFICATION_ENV, evaluate

ROOT = Path(__file__).resolve().parents[2]
BLUEPRINT = yaml.load(
    (ROOT / "blueprints/automation/BOM.Alerts.Companion.Monitor.Warnings.Automation.yaml").read_text(encoding="utf-8"),
    Loader=BlueprintLoader,
)
class SandboxNativeEnvironment(ImmutableSandboxedEnvironment, NativeEnvironment):
    """Approximate HA sandbox restrictions while preserving native values."""


ENV = SandboxNativeEnvironment(undefined=StrictUndefined)
ENV.tests["match"] = NOTIFICATION_ENV.tests["match"]
ENV.filters["regex_replace"] = lambda value, pattern, repl: re.sub(pattern, repl, value)

def as_timestamp(value, default=None):
    try:
        parsed = datetime.fromisoformat(value)
        return parsed.timestamp() if parsed.tzinfo is not None else default
    except (ValueError, TypeError, OverflowError):
        return default

ENV.globals["as_timestamp"] = as_timestamp
SOURCE = "sensor.synthetic_bom_warnings"
SCRIPT = "script.bom_notification"
PHONE = "notify.mobile_app_test_phone"
PERSON = "person.test"


def snapshot(name):
    return json.loads((ROOT / "tests/fixtures" / f"{name}.json").read_text(encoding="utf-8"))


def with_warnings(*items):
    return {"state": str(len(items)), "attributes": {"warnings": list(items)}}


def warning(name="single-warning", index=0):
    return snapshot(name)["attributes"]["warnings"][index]


def run(before=None, after=None, *, startup=False, manual=False, users=None, **overrides):
    """Render variables and dispatch calls without contacting HA or phones."""
    inputs = BLUEPRINT["blueprint"]["input"]
    defaults = {key: value["default"] for key, value in inputs["delivery_options"]["input"].items()}
    defaults.update(
        warning_entity=SOURCE, notification_script=SCRIPT, people=[PERSON],
        notification_services=[PHONE], dashboard_path="/dashboard-weather/warnings",
    )
    defaults.update(overrides)
    linked = {PERSON: "test-user", "person.other": "other-user"} if users is None else users

    class States:
        def __getitem__(self, entity):
            return after if entity == SOURCE else None

        def __call__(self, entity):
            return "off" if entity == SCRIPT else "unknown"

    context = {
        "states": States(),
        "state_attr": lambda entity, attr: linked.get(entity) if attr == "user_id" else None,
    }
    if not manual:
        context["trigger"] = {"id": "startup", "platform": "homeassistant"} if startup else {
            "id": "warning_change", "platform": "state", "from_state": before, "to_state": after,
        }
    calls, extras = [], []

    def render(value, scope):
        if isinstance(value, tuple) and value[0] == "input":
            return defaults[value[1]]
        if isinstance(value, str) and ("{{" in value or "{%" in value):
            return ENV.from_string(value).render(**scope)
        if isinstance(value, dict):
            return {key: render(val, scope) for key, val in value.items()}
        return value

    class StopRun(Exception):
        pass

    def execute(steps, scope):
        for step in steps:
            if "variables" in step:
                for key, value in step["variables"].items():
                    scope[key] = render(value, scope)
            elif "if" in step:
                if render(step["if"][0]["value_template"], scope):
                    execute(render(step["then"], scope), scope)
            elif "repeat" in step:
                for item in render(step["repeat"]["for_each"], scope):
                    execute(step["repeat"]["sequence"], {**scope, "repeat": {"item": item}})
            elif "stop" in step:
                if step.get("error"):
                    raise ValueError(step["stop"])
                raise StopRun
            elif "action" in step:
                action = render(step["action"], scope)
                data = render(step.get("data", {}), scope)
                if action == SCRIPT:
                    calls.append(data)
                else:
                    extras.append(action)
            else:
                raise AssertionError(f"Unhandled step: {step}")

    for key, value in BLUEPRINT["variables"].items():
        context[key] = render(value, context)
    try:
        execute(BLUEPRINT["actions"], context)
    except StopRun:
        pass
    return calls, extras


def events(before, after, **kwargs):
    return [(call["warning_event"], call["warning"]["id"]) for call in run(before, after, **kwargs)[0]]


class AutomationTests(unittest.TestCase):
    def setUp(self):
        self.empty = snapshot("no-warnings")
        self.one = snapshot("single-warning")
        self.revised = snapshot("revised-warning")
        self.id = warning()["id"]

    def test_structure(self):
        self.assertEqual(BLUEPRINT["blueprint"]["domain"], "automation")
        self.assertEqual(BLUEPRINT["mode"], "queued")
        self.assertNotIn("from", BLUEPRINT["triggers"][0])
        self.assertNotIn("to", BLUEPRINT["triggers"][0])

    def test_new(self):
        self.assertEqual(events(self.empty, self.one), [("new", self.id)])

    def test_revision_with_same_count(self):
        self.assertEqual(events(self.one, self.revised), [])
        self.assertEqual(events(self.one, self.revised, suppress_unchanged_renewals=False), [("updated", self.id)])

    def test_unchanged_and_enrichment_only(self):
        self.assertEqual(events(self.one, self.one), [])
        updated = with_warnings({**warning(), "summary": "New enrichment only"})
        self.assertEqual(events(self.one, updated), [])

    def test_multiple_independent_warnings(self):
        items = [warning(), warning("heatwave-warning")]
        self.assertEqual(events(self.empty, with_warnings(*items)), [("new", x["id"]) for x in items])
        after = with_warnings({**warning("revised-warning"), "title": "Changed flood watch"}, items[1])
        self.assertEqual(events(with_warnings(*items), after), [("updated", self.id)])


    def test_update_revision_gate_prevents_same_issue_repeats(self):
        base = warning()
        first = with_warnings(base)
        base = {**base, "summary": "Original flood summary"}
        first = with_warnings(base)
        revision = with_warnings({**base, "issue_time": "2026-01-01T07:00:00Z",
                                  "summary": "New substantial flood hazard"})
        same_issue = with_warnings({**base, "issue_time": "2026-01-01T07:00:00Z",
                                    "summary": "Follow-up enrichment text"})
        old_revision_changed = with_warnings({**base, "summary": "New substantial flood hazard"})
        self.assertEqual(events(first, revision), [("updated", self.id)])
        self.assertEqual(events(revision, same_issue), [])
        self.assertEqual(events(same_issue, revision), [])
        self.assertEqual(events(first, old_revision_changed), [])
        self.assertEqual(events(revision, same_issue, require_new_issue_for_updates=False),
                         [("updated", self.id)])
        self.assertEqual(events(first, revision, suppress_unchanged_renewals=False),
                         [("updated", self.id)])
        backdated = with_warnings({**base, "issue_time": "2026-01-01T06:00:00Z",
                                    "summary": "Revised content from stale feed"})
        self.assertEqual(events(revision, backdated), [])
        equivalent = with_warnings({**base, "issue_time": "2026-01-01T17:00:00+10:00",
                                     "summary": "Yet more text"})
        self.assertEqual(events(revision, equivalent), [])
        invalid_date = with_warnings({**base, "issue_time": "not-a-date", "summary": "New content"})
        self.assertEqual(events(first, invalid_date), [])
        unchanged_content = with_warnings({**base, "issue_time": "2026-01-01T08:00:00Z"})
        self.assertEqual(events(first, unchanged_content), [])
        self.assertEqual(events(first, unchanged_content, suppress_unchanged_renewals=False),
                         [("updated", self.id)])

    def test_dual_source_cached_graphics_and_image_refresh(self):
        base = warning()
        cached_a = {"sequence": 1, "url": "https://api.bom.gov.au/apikey/v1/products/IDQ21047",
                    "local_url": "/media/local/bom/a4ff59e3d24690c2.png", "content_type": "image/png"}
        cached_b = {**cached_a, "local_url": "/media/local/bom/c113f749959ca630.png"}
        before = with_warnings({**base, "images": [cached_a]})
        after = with_warnings({**base, "images": [cached_b]})
        self.assertEqual(events(before, after), [])
        self.assertEqual(events(before, after, require_new_issue_for_updates=False),
                         [("updated", self.id)])
        full_hash = {**cached_b, "local_url": "/media/local/bom/" + "f" * 64 + ".png"}
        self.assertEqual(events(before, with_warnings({**base, "images": [full_hash]}),
                                require_new_issue_for_updates=False), [("updated", self.id)])
        only_online = with_warnings({**base, "images": [{k: v for k, v in cached_a.items() if k != "local_url"}]})
        self.assertEqual(events(only_online, before, refresh_image=True), [("updated", self.id)])
        self.assertEqual(events(only_online, before), [])
        self.assertEqual(events(before, only_online, refresh_image=True), [])

    def test_same_count_replacement(self):
        other = warning("heatwave-warning")
        self.assertEqual(events(self.one, with_warnings(other)), [("new", other["id"]), ("clear", self.id)])

    def test_resolved_preferences(self):
        self.assertEqual(events(self.one, self.empty), [("clear", self.id)])
        self.assertEqual(events(self.one, self.empty, notify_resolved=True), [("resolved", self.id)])
        self.assertEqual(events(self.one, self.empty, replace_previous=False), [])

    def test_explicit_cancellations_are_ineligible(self):
        for fields in ({"phase": "cancelled"},
                       {"issue_type": "Cancel", "severity_code": ["CAN"]},
                       {"issue_type": "Alert", "phase": "cancelled", "severity_code": ["CAN"]},
                       {"issue_type": "Alert", "phase": "cancelled"},
                       {"issue_type": "Alert", "severity_code": ["CAN"]}):
            with self.subTest(fields=fields):
                cancelled = with_warnings({**warning(), **fields, "title": "Synthetic cancellation"})
                self.assertEqual(events(self.empty, cancelled), [])
                self.assertEqual(events(self.one, cancelled), [("clear", self.id)])
                self.assertEqual(events(self.one, cancelled, notify_resolved=True), [("clear", self.id)])
                self.assertEqual(events(self.one, cancelled, replace_previous=False), [])
                self.assertEqual(events(self.one, cancelled, suppress_unchanged_renewals=False), [("clear", self.id)])
                self.assertEqual(events(cancelled, self.empty, notify_resolved=True), [])
                self.assertEqual(events(None, cancelled, startup=True), [])
                self.assertEqual(events(cancelled, self.one), [("new", self.id)])
                self.assertEqual(run(self.one, cancelled, additional_actions=[{"action": "light.turn_on"}])[1], [])

    def test_partial_cancellations_and_final_warnings_remain_eligible(self):
        for fields in ({"issue_type": "Update", "phase": "cancelled", "severity_code": ["STR", "CAN", "GALE"]},
                       {"issue_type": "Alert", "severity_code": ["CAN", "SEV"]},
                       {"issue_type": "Cancel", "phase": "cancelled", "severity_code": ["CAN", "SEV"]},
                       {"phase": "final", "title": "Final synthetic flood warning"},
                       {"severity_code": []}, {"severity_code": ["CAN", None]}, {"severity_code": "CAN"}):
            with self.subTest(fields=fields):
                current = with_warnings({**warning(), **fields})
                self.assertEqual(events(self.empty, current), [("new", self.id)])
        cancelled = {**warning(), "phase": "cancelled"}
        active = warning("heatwave-warning")
        self.assertEqual(events(self.empty, with_warnings(cancelled, active)), [("new", active["id"])])

    def test_disabled_notifications(self):
        self.assertEqual(events(self.empty, self.one, notify_new=False), [])
        self.assertEqual(events(self.one, self.revised, notify_updated=False), [])

    def test_warning_type_filter(self):
        self.assertEqual(events(self.empty, self.one, warning_types=["heatwave_warning"]), [])
        self.assertEqual(events(self.one, self.empty, warning_types=["heatwave_warning"]), [])
        self.assertEqual(events(self.empty, self.one, warning_types=["flood_watch"]), [("new", self.id)])

    def test_named_location_include_exclude_and_scope_lifecycle(self):
        coast = {**warning(), "area_summary": ["Noosa Heads and Maroochydore"],
                 "summary": "Synthetic storm affecting Noosa Heads, Maroochydore."}
        inland = {**warning("heatwave-warning"), "area_summary": ["Gympie"],
                  "summary": "Synthetic inland hazard for Gympie."}
        both = {**coast, "area_summary": ["Noosa Heads, Gympie and Maroochydore"]}
        old = with_warnings(coast, inland)
        for place in ("Noosa Heads", "noosa heads", "Maroochydore"):
            with self.subTest(place=place):
                self.assertEqual(events(self.empty, old, include_locations=[place]), [("new", coast["id"])])
        self.assertEqual(events(self.empty, old, include_locations=["Roma"]), [])
        self.assertEqual(events(self.empty, old, include_locations=["Noos"]), [])
        self.assertEqual(events(self.empty, old, exclude_locations=["Gympie"]), [("new", coast["id"])])
        self.assertEqual(events(self.empty, old, include_locations=["Noosa Heads"],
                                exclude_locations=["Gympie"]), [("new", coast["id"])])
        self.assertEqual(events(self.empty, with_warnings(both), include_locations=["Noosa Heads"],
                                exclude_locations=["Gympie"]), [])
        # The product ID is unchanged. Leaving the location scope clears the tagged alert.
        self.assertEqual(events(with_warnings(coast), with_warnings(both),
                                include_locations=["Noosa Heads"], exclude_locations=["Gympie"]),
                         [("clear", coast["id"])])
        self.assertEqual(events(with_warnings(both), with_warnings(coast),
                                include_locations=["Noosa Heads"], exclude_locations=["Gympie"]),
                         [("new", coast["id"])])
        self.assertEqual(events(with_warnings(coast), with_warnings(both),
                                include_locations=["Noosa Heads"], exclude_locations=["Gympie"],
                                replace_previous=False), [])
        # Valid no-matches do not count as missing or unavailable data.
        self.assertEqual(events(self.empty, with_warnings(coast), include_locations=["Roma"]), [])
        self.assertEqual(events(with_warnings(coast), self.empty, include_locations=["Roma"]), [])
        self.assertEqual(events(None, old, startup=True, resend_on_recovery=True,
                                include_locations=["Gympie"]), [("new", inland["id"])])
        self.assertEqual(run(self.empty, old, include_locations=["Gympie"],
                             additional_actions=[{"action": "light.turn_on"}])[1], ["light.turn_on"])

    def test_location_fields_and_validation(self):
        candidate = {**warning(), "title": "TEST warning", "sub_title": "Part of Noosa Heads",
                     "area_summary": ["Wide Bay"], "summary": None, "details": "Maroochydore district",
                     "river_heights": [{"location": "Cooroy", "height": 0.0}]}
        for name in ("Noosa Heads", "Wide Bay", "Maroochydore", "Cooroy"):
            self.assertEqual(events(self.empty, with_warnings(candidate), include_locations=[name]),
                             [("new", candidate["id"])])
        candidate["weather_situation"] = "Caloundra"
        candidate["safety_advice"] = "Gympie"
        self.assertEqual(events(self.empty, with_warnings(candidate), include_locations=["Caloundra"]), [])
        self.assertEqual(events(self.empty, with_warnings(candidate), include_locations=["Gympie"]), [])
        for invalid in ("Noosa", 1, [None], ["x" * 81], ["Noosa"] * 51):
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    run(self.empty, with_warnings(candidate), include_locations=invalid)
                with self.assertRaises(ValueError):
                    run(self.empty, with_warnings(candidate), exclude_locations=invalid)

    def test_material_text_and_area_changes(self):
        for field in ("type", "title", "short_title", "state", "warning_group_type", "area_id",
                      "summary", "weather_situation", "details", "safety_advice"):
            with self.subTest(field=field):
                old = with_warnings({**warning(), field: "Original content"})
                new = with_warnings({**warning(), field: "Changed content"})
                self.assertEqual(events(old, new), [])
                self.assertEqual(events(old, new, require_new_issue_for_updates=False), [("updated", self.id)])
                self.assertEqual(events(old, new, notify_updated=False), [])
                self.assertEqual(events(old, new, suppress_unchanged_renewals=False), [])

    def test_renewal_metadata_and_whitespace_ignored(self):
        old = with_warnings({**warning(), "summary": "Synthetic text\nwith spaces"})
        new = with_warnings({**warning("revised-warning"), "summary": " Synthetic   text with spaces ",
                             "warning_number": 12, "next_issue": "Tomorrow", "expiry_time": "2026-01-03T00:00:00Z",
                             "enrichment_status": "complete", "validity_period": "Renewed"})
        self.assertEqual(events(old, new), [])
        self.assertEqual(run(old, new, additional_actions=[{"action": "light.turn_on"}]), ([], []))
        self.assertEqual(events(old, new, notify_expiry_changes=True), [("updated", self.id)])

    def test_partial_enrichment_and_missing_comparable_data(self):
        full = with_warnings({**warning(), "summary": "Synthetic text", "safety_advice": "Synthetic advice"})
        for field in (None, "", 123, [], {}):
            with self.subTest(field=field):
                partial = with_warnings({**warning("revised-warning"), "summary": field,
                                         "enrichment_status": "unavailable"})
                self.assertEqual(events(full, partial), [])
                self.assertEqual(events(partial, full), [])
        partial_changed_title = with_warnings({**warning(), "title": "Different affected area"})
        self.assertEqual(events(full, partial_changed_title), [])
        self.assertEqual(events(full, partial_changed_title, require_new_issue_for_updates=False), [("updated", self.id)])

    def test_river_changes_opt_in(self):
        gauge = {"location": "Gauge A", "height": 4.2, "unit": "m", "tendency": "rising", "observation_time": "8:00 am"}
        second = {**gauge, "location": "Gauge B"}
        old = with_warnings({**warning(), "river_heights": [gauge, second]})
        for change in ({"height": 4.3}, {"tendency": "falling"}, {"unit": "cm"}):
            new = with_warnings({**warning(), "river_heights": [{**gauge, **change}, second]})
            self.assertEqual(events(old, new), [])
            self.assertEqual(events(old, new, notify_river_changes=True), [])
            self.assertEqual(events(old, new, notify_river_changes=True, require_new_issue_for_updates=False),
                             [("updated", self.id)])
        for rows in ([second, {**gauge, "observation_time": "9:00 am"}], [second], [], None,
                     [None, {**gauge, "height": True}]):
            self.assertEqual(events(old, with_warnings({**warning(), "river_heights": rows}), notify_river_changes=True), [])

    def test_hash_graphic_changes(self):
        def graphic(sequence, digest, folder="local"):
            return {"sequence": sequence, "url": f"/media/{folder}/bom/{digest}.png", "content_type": "image/png"}
        a = graphic(1, "0123456789abcdef")
        b = graphic(2, "1234567890123456")
        c = graphic(2, "1234567890123457")
        old = with_warnings({**warning(), "images": [a, b]})
        changed = with_warnings({**warning(), "images": [a, c]})
        self.assertEqual(events(old, changed), [])
        self.assertEqual(events(old, changed, require_new_issue_for_updates=False), [("updated", self.id)])
        self.assertEqual(events(old, changed, notify_graphic_changes=False), [])
        self.assertEqual(events(old, changed, suppress_unchanged_renewals=False), [])
        for images in ([b, a], [a], [b], [], None, [a, graphic(2, "revision-new")],
                       [a, graphic(2, "1234567890123456", "other")],
                       [a, {**b, "title": "Changed caption"}],
                       [a, {**c, "sequence": 3}], [a, {**c, "content_type": "text/html"}],
                       [a, {**c, "url": "/media/local/../1234567890123457.png"}]):
            with self.subTest(images=images):
                new = with_warnings({**warning(), "images": images})
                self.assertEqual(events(old, new), [])
                self.assertEqual(events(new, old), [])

    def test_excluded_types_precede_inclusion_and_suppress_all_delivery(self):
        flood = warning()
        heat = warning("heatwave-warning")
        both = with_warnings(flood, heat)
        preferences = {"excluded_warning_types": ["flood_watch"],
                       "warning_types": ["flood_watch", "heatwave_warning"],
                       "additional_actions": [{"action": "light.turn_on"}]}
        self.assertEqual(events(self.empty, both, **preferences), [("new", heat["id"])])
        self.assertEqual(run(self.empty, self.one, **preferences), ([], []))
        self.assertEqual(run(self.one, self.empty, notify_resolved=True, **preferences), ([], []))
        self.assertEqual(run(self.one, with_warnings({**flood, "title": "Changed"}), **preferences), ([], []))
        self.assertEqual(events(None, both, startup=True, **preferences), [])
        self.assertEqual(events(None, both, startup=True, resend_on_recovery=True, **preferences),
                         [("new", heat["id"])])
        self.assertEqual(events(self.empty, both, excluded_warning_types=["heatwave_warning"]), [("new", self.id)])
        self.assertTrue(run(manual=True, **preferences)[0][0]["test_mode"])

    def test_type_transition_clears_or_delivers_without_false_resolution(self):
        excluded = with_warnings({**warning(), "type": "heatwave_warning"})
        preferences = {"excluded_warning_types": ["heatwave_warning"], "notify_resolved": True}
        self.assertEqual(events(self.one, excluded, **preferences), [("clear", self.id)])
        self.assertEqual(events(excluded, self.one, **preferences), [("new", self.id)])
        self.assertEqual(events(self.one, excluded, replace_previous=False, **preferences), [])

    def test_malformed_type_filter_fails_closed(self):
        for key in ("warning_types", "excluded_warning_types"):
            for value in ("flood_watch", [1], {}, None):
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    run(self.empty, self.one, **{key: value})

    def test_bad_snapshots_do_not_resolve(self):
        bad = [None, snapshot("unavailable"), snapshot("unknown"), snapshot("malformed"),
               {"state": "0", "attributes": {"warnings": [warning()]}},
               with_warnings({"title": "missing ID"}), with_warnings(warning(), warning()),
               with_warnings(None), {"state": "0", "attributes": {"warnings": ""}}]
        for item in bad:
            with self.subTest(item=item):
                self.assertEqual(events(self.one, item), [])
                self.assertEqual(events(item, self.empty), [])

    def test_recovery_and_startup(self):
        unavailable = snapshot("unavailable")
        self.assertEqual(events(unavailable, self.one), [])
        self.assertEqual(events(unavailable, self.one, resend_on_recovery=True), [("new", self.id)])
        self.assertEqual(events(None, self.one, startup=True), [])
        self.assertEqual(events(None, self.one, startup=True, resend_on_recovery=True), [("new", self.id)])
        self.assertEqual(events(None, self.empty, startup=True), [])
        self.assertEqual(events(None, self.one, startup=True, resend_on_recovery=False), [])
        self.assertEqual(events(None, unavailable, startup=True), [])

    def test_missing_revision_is_not_an_update(self):
        item = warning()
        item.pop("issue_time")
        self.assertEqual(events(self.empty, with_warnings(item)), [("new", self.id)])
        self.assertEqual(events(with_warnings(item), self.one), [])
        self.assertEqual(events(self.one, with_warnings(item)), [])

    def test_image_refresh_opt_in(self):
        image = warning("first-image-failed")["images"]
        after = with_warnings({**warning(), "images": image})
        self.assertEqual(events(self.one, after), [])
        self.assertEqual(events(self.one, after, refresh_image=True), [("updated", self.id)])
        self.assertEqual(events(after, after, refresh_image=True), [])
        for preference in ("include_image", "replace_previous", "notify_updated"):
            self.assertEqual(events(self.one, after, refresh_image=True, **{preference: False}), [])

    def test_invalid_image_is_not_a_refresh(self):
        for images in ([], None, [{"url": "https://example.invalid/x.png", "content_type": "image/png"}],
                       [{"url": "/media/local/../private.png", "content_type": "image/png"}]):
            after = with_warnings({**warning(), "images": images})
            self.assertEqual(events(self.one, after, refresh_image=True), [])

    def test_explicit_recipient_mapping_and_deduplication(self):
        phone2 = "notify.mobile_app_second_phone"
        calls, _ = run(self.empty, self.one, people=[PERSON, "person.other", PERSON],
                       notification_services=[PHONE, phone2, PHONE])
        self.assertEqual(calls[0]["notification_services"], [PHONE, phone2])
        for call in evaluate(**calls[0]):
            self.assertIn(call[0], [PHONE, phone2])

    def test_invalid_people_and_destinations_fail_closed(self):
        for people in ([], "person.test", ["sensor.test"], ["person.missing"], [PERSON, "person.missing"]):
            with self.subTest(people=people), self.assertRaises(ValueError):
                run(self.empty, self.one, people=people)
        for services in (PHONE, ["notify.notify"], ["notify.mobile_app"], [PHONE, "notify.notify"], [1]):
            with self.subTest(services=services), self.assertRaises(ValueError):
                run(self.empty, self.one, notification_services=services)

    def test_dashboard_and_script_guard(self):
        for path in ("https://example.invalid", "//host/path", "/../private"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                run(self.empty, self.one, dashboard_path=path)
        with self.assertRaises(ValueError):
            run(self.empty, self.one, notification_script="script.missing")

    def test_optional_dashboard_and_services(self):
        inputs = BLUEPRINT["blueprint"]["input"]
        self.assertEqual(inputs["dashboard_path"]["default"], "")
        self.assertEqual(inputs["notification_services"]["default"], [])
        calls, _ = run(self.empty, self.one, dashboard_path="")
        data = evaluate(**calls[0])[0][1]["data"]
        self.assertNotIn("url", data)
        self.assertNotIn("clickAction", data)
        calls, extras = run(self.empty, self.one, notification_services=[], dashboard_path="",
                            additional_actions=[{"action": "light.turn_on"}])
        self.assertEqual(calls, [])
        self.assertEqual(extras, ["light.turn_on"])
        self.assertEqual(run(manual=True, notification_services=[], dashboard_path=""), ([], []))
        self.assertEqual(run(self.one, self.empty, notification_services=[]), ([], []))

    def test_manual_test_uses_script_and_no_live_actions(self):
        calls, extras = run(manual=True, additional_actions=[{"action": "light.turn_on"}])
        self.assertEqual(len(calls), 1)
        self.assertTrue(calls[0]["test_mode"])
        self.assertEqual(extras, [])
        self.assertIn("TEST", evaluate(**calls[0])[0][1]["title"])

    def test_additional_actions_not_used_on_clear(self):
        extra = [{"action": "light.turn_on"}]
        self.assertEqual(run(self.empty, self.one, additional_actions=extra)[1], ["light.turn_on"])
        self.assertEqual(run(self.one, self.empty, additional_actions=extra)[1], [])
        self.assertEqual(run(self.one, self.empty, notify_resolved=True, additional_actions=extra)[1], ["light.turn_on"])

    def test_end_to_end_navigation_and_replacement(self):
        path = "/dashboard-weather/warnings#bom"
        new_call = run(self.empty, self.one, dashboard_path=path)[0][0]
        revised = with_warnings({**warning("revised-warning"), "title": "Changed flood watch"})
        update_call = run(self.one, revised, dashboard_path=path)[0][0]
        clear_call = run(self.revised, self.empty, dashboard_path=path)[0][0]
        new = evaluate(**new_call)[0][1]
        updated = evaluate(**update_call)[0][1]
        cleared = evaluate(**clear_call)[0][1]
        self.assertEqual(new["data"]["url"], path)
        self.assertEqual(new["data"]["clickAction"], path)
        self.assertEqual(new["data"]["tag"], updated["data"]["tag"])
        self.assertEqual(cleared["data"]["tag"], new["data"]["tag"])
        self.assertEqual(cleared["message"], "clear_notification")


if __name__ == "__main__":
    unittest.main()
