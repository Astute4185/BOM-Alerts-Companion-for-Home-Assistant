"""Offline tests of the actual blueprint templates, not a HA runtime emulator.

Only HA-specific helpers used in these templates are stubbed. Blueprint import,
service dispatch, mobile rendering and access control require real HA testing.
"""

import hashlib
import json
import re
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml
from jinja2 import StrictUndefined
from jinja2.nativetypes import NativeEnvironment

ROOT = Path(__file__).resolve().parents[2]


class BlueprintLoader(yaml.SafeLoader):
    """Read HA's !input marker without executing arbitrary YAML tags."""


def unique_mapping(loader, node):
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node)
        if key in result:
            raise ValueError(f"Duplicate YAML key: {key}")
        result[key] = loader.construct_object(value_node)
    return result


BlueprintLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, unique_mapping
)
BlueprintLoader.add_constructor("!input", lambda loader, node: ("input", loader.construct_scalar(node)))

BLUEPRINT = yaml.load(
    (ROOT / "blueprints/script/BOM.Alerts.Companion.Send.Warning.Script.yaml").read_text(encoding="utf-8"),
    Loader=BlueprintLoader,
)


def as_datetime(value, default=None):
    try:
        return datetime.fromisoformat(value)
    except (ValueError, TypeError):
        return default


ENV = NativeEnvironment(undefined=StrictUndefined)
ENV.tests["match"] = lambda value, pattern: bool(re.match(pattern, value))
ENV.filters["to_json"] = json.dumps
ENV.filters["sha256"] = lambda value: hashlib.sha256(value.encode("utf-8")).hexdigest()
ENV.globals.update(
    as_datetime=as_datetime,
    as_local=lambda value: value.astimezone(timezone(timedelta(hours=10), "AEST")),
)


def warning(name="flood-warning", index=0):
    path = ROOT / "tests/fixtures" / f"{name}.json"
    return json.loads(path.read_text(encoding="utf-8"))["attributes"]["warnings"][index]


def render(value, context):
    if isinstance(value, tuple) and value[0] == "input":
        return context["inputs"][value[1]]
    if isinstance(value, str) and ("{{" in value or "{%" in value):
        return ENV.from_string(value).render(**context)
    if isinstance(value, dict):
        return {key: render(val, context) for key, val in value.items()}
    return value


def evaluate(presentation="standard", inputs=None, **overrides):
    """Evaluate variables, guards and dispatch payloads from blueprint itself."""
    defaults = {key: val["default"] for key, val in BLUEPRINT["blueprint"]["input"].items()}
    defaults.update(presentation=presentation, **(inputs or {}))
    context = {
        "inputs": defaults,
        "warning": warning(),
        "source_entity": "sensor.synthetic_bom_warnings",
        "notification_services": ["notify.mobile_app_test_phone"],
        "dashboard_path": "/dashboard-weather/warnings",
        **overrides,
    }
    calls = []
    for step in BLUEPRINT["sequence"]:
        if "variables" in step:
            for key, value in step["variables"].items():
                context[key] = render(value, context)
        elif "if" in step:
            if render(step["if"][0]["value_template"], context):
                stop = step["then"][0]
                if stop.get("error"):
                    raise ValueError(stop["stop"])
                return calls
        elif "repeat" in step:
            repeat = step["repeat"]
            for item in render(repeat["for_each"], context):
                scoped = {**context, "repeat": {"item": item}}
                branch = repeat["sequence"][0]
                action = branch["then" if render(branch["if"][0]["value_template"], scoped) else "else"][0]
                calls.append((render(action["action"], scoped), render(action["data"], scoped)))
        else:
            raise AssertionError(f"Unhandled blueprint step: {step}")
    return calls


def payload(**kwargs):
    return evaluate(**kwargs)[0][1]


class NotificationTests(unittest.TestCase):
    def test_structure(self):
        self.assertEqual(BLUEPRINT["blueprint"]["domain"], "script")
        self.assertEqual(BLUEPRINT["mode"], "queued")
        self.assertIn("notification_services", BLUEPRINT["fields"])
        self.assertIn("dashboard_path", BLUEPRINT["fields"])
        self.assertNotIn("trigger", BLUEPRINT)

    def test_standard(self):
        result = payload()
        self.assertEqual(result["title"], "BOM | New Flood Watch")
        for text in ("Synthetic flood summary.", "Safety advice:", "01 Jan 2026 11:00 AEST", "Next update: Later today."):
            self.assertIn(text, result["message"])
        self.assertNotIn("Synthetic details.", result["message"])
        self.assertNotIn("image", result["data"])

    def test_compact(self):
        result = payload(presentation="compact", warning=warning("heatwave-warning"))
        self.assertIn("Synthetic heatwave summary.", result["message"])
        self.assertNotIn("Issued:", result["message"])
        self.assertNotIn("image", result["data"])

    def test_detailed(self):
        result = payload(presentation="detailed")
        self.assertIn("Synthetic weather situation.", result["message"])
        self.assertIn("Synthetic details.", result["message"])
        self.assertIn("Example validity period.", result["message"])

    def test_optional_toggles(self):
        result = payload(include_summary=False, include_safety_advice=False)
        self.assertNotIn("Synthetic flood summary.", result["message"])
        self.assertNotIn("Safety advice:", result["message"])
        self.assertNotIn("image", payload(warning=warning("heatwave-warning"), include_image=False)["data"])

    def test_base_warning(self):
        result = payload(warning=warning("single-warning"))
        self.assertIn("Synthetic flood watch", result["message"])
        self.assertNotIn("None", result["message"])
        self.assertEqual(len(result["data"]["actions"]), 1)

    def test_missing_issue_time_and_bad_optional_fields(self):
        result = payload(warning={"id": "x", "title": "Test", "summary": None, "details": 123, "issue_time": "invalid"}, presentation="detailed")
        self.assertEqual(result["message"], "Test")

    def test_dashboard_navigation(self):
        for path in ("/lovelace/0", "/dashboard-weather/warnings", "/dashboard-weather/warnings#bom"):
            with self.subTest(path=path):
                data = payload(dashboard_path=path)["data"]
                self.assertEqual(data["url"], path)
                self.assertEqual(data["clickAction"], path)
                self.assertEqual(data["actions"][0], {"action": "URI", "title": "View warnings", "uri": path})

    def test_invalid_dashboard_navigation(self):
        for path in ("https://example.invalid", "//example.invalid", "/../config", "/dashboard?q=x", "app://other", "/dashboard/%2e%2e"):
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "relative Home Assistant"):
                payload(dashboard_path=path)

    def test_optional_dashboard(self):
        for path in ("", "   "):
            data = payload(dashboard_path=path)["data"]
            self.assertNotIn("url", data)
            self.assertNotIn("clickAction", data)
            self.assertEqual(data["actions"], [{"action": "URI", "title": "Official warning", "uri": warning()["warning_url"]}])
        data = payload(dashboard_path="", warning=warning("single-warning"))["data"]
        self.assertNotIn("actions", data)
        self.assertEqual(BLUEPRINT["fields"]["dashboard_path"]["default"], "")

    def test_optional_recipients(self):
        self.assertEqual(BLUEPRINT["fields"]["notification_services"]["default"], [])
        self.assertEqual(evaluate(notification_services=[]), [])

    def test_official_link(self):
        self.assertEqual(payload()["data"]["actions"][1]["uri"], warning()["warning_url"])
        for url in ("javascript:alert(1)", "http://example.invalid", "https://user@example.invalid", "https://example.invalid/a b"):
            with self.subTest(url=url):
                self.assertEqual(len(payload(warning={**warning(), "warning_url": url})["data"]["actions"]), 1)

    def test_ordered_images(self):
        for name in ("single-image", "heatwave-warning", "image-gap", "first-image-failed"):
            with self.subTest(name=name):
                item = warning(name)
                self.assertEqual(payload(warning=item)["data"]["image"], item["images"][0]["url"])

    def test_current_schema_uses_cached_media_without_exposing_remote(self):
        item = warning("heatwave-warning")
        original = item["images"][0]
        remote = "https://api.bom.gov.au/apikey/v1/products/IDQ21047"
        item["images"] = [{**original, "url": remote, "local_url": original["url"], "cache_status": "cached"}]
        self.assertEqual(payload(warning=item)["data"]["image"], original["url"])
        item["images"][0]["local_url"] = "/media/local/../not-safe.png"
        self.assertNotIn("image", payload(warning=item)["data"])
        item["images"][0].pop("local_url")
        self.assertNotIn("image", payload(warning=item)["data"])

    def test_image_unavailable_or_legacy(self):
        for extra in ({}, {"images": []}, {"images": None}, {"image_url": "/media/local/old.png"}, {"images": ["bad"]}, {"images": [{"url": "https://example.invalid/x.png", "content_type": "image/png"}]}, {"images": [{"url": "/media/local/../private.png", "content_type": "image/png"}]}):
            with self.subTest(extra=extra):
                self.assertNotIn("image", payload(warning={**warning(), **extra})["data"])

    def test_recipients_deduplicated(self):
        a, b = "notify.mobile_app_one", "notify.mobile_app_two"
        calls = evaluate(notification_services=[a, a, b])
        self.assertEqual([service for service, _ in calls], [a, b])
        self.assertEqual(calls[0][1], calls[1][1])

    def test_invalid_recipients_rejected(self):
        for services in ("notify.mobile_app_test", ["notify.notify"], ["light.turn_on"], [1], ["notify.mobile_app_one", "notify.notify"]):
            with self.subTest(services=services), self.assertRaisesRegex(ValueError, "explicit Companion App"):
                payload(notification_services=services)

    def test_identity_validation(self):
        for item in ({}, None, {"id": 1}, {"id": " "}):
            with self.subTest(item=item), self.assertRaisesRegex(ValueError, "Invalid warning identity"):
                payload(warning=item)
        with self.assertRaisesRegex(ValueError, "Invalid warning identity"):
            payload(source_entity="")
        with self.assertRaisesRegex(ValueError, "Invalid warning identity"):
            payload(warning_event="unknown")

    def test_replacement_tag(self):
        original = payload(warning=warning("single-warning"))["data"]
        updated = payload(warning=warning("revised-warning"), warning_event="updated")
        self.assertIn("Updated", updated["title"])
        self.assertIsInstance(original["tag"], str)
        self.assertIsInstance(original["group"], str)
        self.assertEqual(original["tag"], updated["data"]["tag"])
        self.assertNotEqual(original["tag"], payload(warning=warning("heatwave-warning"))["data"]["tag"])
        self.assertEqual(original["group"], payload(warning=warning("heatwave-warning"))["data"]["group"])
        self.assertNotEqual(original["tag"], payload(warning=warning("single-warning"), source_entity="sensor.other")["data"]["tag"])
        self.assertNotIn("tag", payload(replace_previous=False)["data"])

    def test_tags_fit_apns_byte_limit(self):
        cases = (
            {"test_mode": True},
            {"source_entity": "sensor.upper_coomera_warnings", "warning": {"id": "IDQ21035"}},
            {"source_entity": "sensor." + "long_location_" * 15, "warning": {"id": "警報" * 100}},
            {"inputs": {"tag_namespace": "長い名前空間" * 50}},
        )
        for case in cases:
            with self.subTest(case=case):
                tag = payload(**case)["data"]["tag"]
                self.assertRegex(tag, r"^bom:[0-9a-f]{60}$")
                self.assertEqual(len(tag.encode("utf-8")), 64)

    def test_tag_lifecycle_for_both_recipients(self):
        services = ["notify.mobile_app_android", "notify.mobile_app_iphone"]
        options = {
            "notification_services": services,
            "source_entity": "sensor.upper_coomera_warnings",
            "warning": {"id": "IDQ21035", "title": "Synthetic warning"},
        }
        tag = payload(**options)["data"]["tag"]
        for event in ("new", "updated", "resolved", "clear"):
            with self.subTest(event=event):
                calls = evaluate(**options, warning_event=event)
                self.assertEqual([service for service, _ in calls], services)
                self.assertEqual([data["data"]["tag"] for _, data in calls], [tag, tag])
                if event == "clear":
                    self.assertTrue(all(data == {"message": "clear_notification", "data": {"tag": tag}}
                                        for _, data in calls))

    def test_readable_group_label(self):
        data = payload()["data"]
        self.assertEqual(data["group"], "BOM Weather Warnings — Synthetic Bom Warnings")
        identity = json.dumps([
            "bom-alerts-extended", "live", "sensor.synthetic_bom_warnings", warning()["id"]
        ])
        self.assertEqual(data["tag"], "bom:" + hashlib.sha256(identity.encode("utf-8")).hexdigest()[:60])
        self.assertNotIn("channel", data)
        self.assertNotEqual(data["group"], payload(source_entity="sensor.other")["data"]["group"])
        self.assertEqual(payload(test_mode=True)["data"]["group"], "BOM Weather Warnings — Test")
        self.assertEqual(
            payload(inputs={"tag_namespace": "other-server"})["data"]["group"],
            "BOM Weather Warnings — Synthetic Bom Warnings (other-server)",
        )

    def test_warning_colours_do_not_override_integration_icons(self):
        cases = {
            "flood_warning": "#1976D2",
            "flood_watch": "#1976D2",
            "heatwave_warning": "#F57C00",
            "severe_thunderstorm_warning": "#7B1FA2",
            "severe_weather_warning": "#546E7A",
            "tropical_cyclone_warning": "#C62828",
            "damaging_winds": "#546E7A",
            "marine_wind_warning": "#546E7A",
            "ocean_wind_warning": "#546E7A",
            "fire_weather_warning": "#D84315",
            "tsunami_warning": "#00838F",
            "frost_warning": "#0288D1",
            " HEATWAVE_WARNING ": "#F57C00",
        }
        for kind, expected_colour in cases.items():
            for event in ("new", "updated"):
                with self.subTest(kind=kind, event=event):
                    item = {**warning(), "type": kind, "icon": "mdi:weather-windy"}
                    data = payload(warning=item, warning_event=event)["data"]
                    self.assertEqual(data["notification_icon"], item["icon"])
                    self.assertEqual(data["color"], expected_colour)

    def test_sensor_icon_is_authoritative_regardless_of_warning_type(self):
        # Same source icon is passed through even for unknown and unmatched type codes.
        for kind, icon in (("marine_wind_warning", "mdi:weather-windy"),
                           ("severe_thunderstorm_warning", "mdi:weather-lightning"),
                           ("future_unknown_warning", "mdi:rocket-launch")):
            with self.subTest(kind=kind):
                data = payload(warning={**warning(), "type": kind, "icon": icon})["data"]
                self.assertEqual(data["notification_icon"], icon)
        # The type itself must never be used to select a custom icon.
        self.assertNotIn("notification_icon", payload(warning={**warning(), "type": "marine_wind_warning"})["data"])

    def test_missing_or_invalid_source_icon_is_omitted(self):
        for icon in (None, "", "mdi:", "mdi:bad/icon", "mdi:weather windy",
                     "https://example.invalid/icon.png", 1, [], {}, "mdi:" + "x" * 100):
            with self.subTest(icon=icon):
                item = {**warning(), "type": "marine_wind_warning", "icon": icon}
                data = payload(warning=item)["data"]
                self.assertNotIn("notification_icon", data)
                self.assertEqual(data["color"], "#546E7A")
        self.assertNotIn("notification_icon", payload(warning=warning())["data"])

    def test_resolved_and_clear_icon_exceptions(self):
        item = {**warning(), "type": "marine_wind_warning", "icon": "mdi:weather-windy"}
        self.assertEqual(payload(warning=item, warning_event="resolved")["data"]["notification_icon"],
                         "mdi:check-circle")
        self.assertEqual(payload(warning=item, warning_event="clear")["data"].keys(), {"tag"})
        self.assertNotIn("notification_icon", payload(warning=item,
            inputs={"use_warning_icons": False})["data"])

    def test_unknown_or_malformed_warning_type(self):
        for kind in ("future_warning", "", None, 12, [], {"type": "flood_watch"}):
            with self.subTest(kind=kind):
                data = payload(warning={**warning(), "type": kind})["data"]
                self.assertNotIn("notification_icon", data)
                self.assertEqual(data["color"], "#F9A825")
        item = warning()
        del item["type"]
        self.assertNotIn("notification_icon", payload(warning=item)["data"])

    def test_independent_style_toggles_preserve_payload(self):
        item = {**warning("heatwave-warning"), "icon": "mdi:thermometer-high"}
        for event in ("new", "updated", "resolved", "clear"):
            for icons in (True, False):
                for colours in (True, False):
                    with self.subTest(event=event, icons=icons, colours=colours):
                        baseline = payload(warning=item, warning_event=event, inputs={
                            "use_warning_icons": False, "use_warning_colours": False,
                        })
                        result = payload(warning=item, warning_event=event, inputs={
                            "use_warning_icons": icons, "use_warning_colours": colours,
                        })
                        data = result["data"]
                        self.assertEqual("notification_icon" in data, icons and event != "clear")
                        self.assertEqual("color" in data, colours and event != "clear")
                        data.pop("notification_icon", None)
                        data.pop("color", None)
                        self.assertEqual(result, baseline)

    def test_resolved_and_synthetic_styles(self):
        resolved = payload(warning_event="resolved")["data"]
        self.assertEqual(resolved["notification_icon"], "mdi:check-circle")
        self.assertEqual(resolved["color"], "#2E7D32")
        synthetic = payload(test_mode=True)["data"]
        self.assertEqual(synthetic["notification_icon"], "mdi:water-alert")
        self.assertEqual(synthetic["color"], "#1976D2")
        self.assertEqual(payload(test_mode=True, warning_event="clear"), {
            "message": "clear_notification", "data": {"tag": synthetic["tag"]},
        })

    def test_cancelled_warning_direct_calls_are_suppressed(self):
        for fields in (
            {"issue_type": "Alert", "phase": "cancelled", "severity_code": ["CAN"]},
            {"issue_type": " Cancel ", "severity_code": ["CAN"]},
            {"phase": " CANCELLED "},
            {"issue_type": "Alert", "severity_code": [" can "]},
        ):
            item = {**warning("heatwave-warning"), **fields}
            for event in ("new", "updated", "resolved"):
                with self.subTest(fields=fields, event=event):
                    self.assertEqual(evaluate(warning=item, warning_event=event), [])
            self.assertEqual(payload(warning=item, warning_event="clear"), {
                "message": "clear_notification",
                "data": {"tag": payload(warning=warning("heatwave-warning"))["data"]["tag"]},
            })

    def test_partial_cancellation_and_final_warning_direct_calls(self):
        for fields in (
            {"issue_type": "Alert", "phase": "cancelled", "severity_code": ["CAN", "SEV"]},
            {"issue_type": " Cancel ", "phase": "cancelled", "severity_code": ["CAN", "SEV"]},
            {"issue_type": "Update", "phase": "cancelled", "severity_code": ["STR", "CAN", "GALE"]},
            {"issue_type": "Update", "phase": "final", "severity_code": ["BLWMIN"]},
            {"severity_code": ["CAN", None]},
            {"severity_code": "CAN"},
            {"severity_code": []},
        ):
            for event in ("new", "updated", "resolved"):
                with self.subTest(fields=fields, event=event):
                    self.assertEqual(len(evaluate(warning={**warning(), **fields}, warning_event=event)), 1)

    def test_resolved(self):
        result = payload(warning_event="resolved", warning=warning("heatwave-warning"))
        self.assertIn("Resolved", result["title"])
        self.assertIn("has resolved for this warning location", result["message"])
        self.assertNotIn("image", result["data"])
        self.assertEqual(len(result["data"]["actions"]), 1)

    def test_clear(self):
        result = payload(warning_event="clear", dashboard_path="")
        self.assertEqual(result, {"message": "clear_notification", "data": {"tag": payload()["data"]["tag"]}})

    def test_synthetic_mode(self):
        result = payload(test_mode=True, warning=None, source_entity=None, replace_previous=False)
        self.assertIn("TEST", result["title"])
        self.assertIn("not an active weather warning", result["message"])
        self.assertNotEqual(result["data"]["tag"], payload()["data"]["tag"])
        clear = payload(test_mode=True, warning_event="clear", warning=None, source_entity=None, dashboard_path="")
        self.assertEqual(clear["data"]["tag"], result["data"]["tag"])

    def test_custom_prefix_and_namespace(self):
        result = payload(inputs={"title_prefix": "Weather", "tag_namespace": "other-server"})
        self.assertTrue(result["title"].startswith("Weather |"))
        self.assertNotEqual(result["data"]["tag"], payload()["data"]["tag"])


if __name__ == "__main__":
    unittest.main()
