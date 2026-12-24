"""Offline validation of the dev package and real notification lifecycle templates."""
import copy
import hashlib
import unittest
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

import yaml

from test_automation import BLUEPRINT, ENV, events, run
from test_notification import BlueprintLoader, evaluate

ROOT = Path(__file__).resolve().parents[2]
DEV = ROOT / "dev/warning-harness"
SENSOR = "sensor.bom_alerts_dev_warnings"
HELPER = "input_select.bom_alerts_dev_scenario"
PACKAGE = yaml.safe_load((DEV / "bom_alerts_dev.yaml").read_text(encoding="utf-8"))
TEMPLATE = PACKAGE["template"][0]
SCENARIOS = TEMPLATE["actions"][0]["variables"]["scenarios"]


def snapshot(scenario):
    """Render the actual package's variable and sensor templates offline."""
    ctx = {"states": lambda entity: scenario if entity == HELPER else "unknown",
           "now": lambda: datetime(2026, 1, 1, tzinfo=timezone.utc)}
    def render(value):
        return ENV.from_string(value).render(**ctx) if isinstance(value, str) and "{{" in value else value
    for action in TEMPLATE["actions"]:
        for key, value in action["variables"].items():
            ctx[key] = render(value)
    sensor = TEMPLATE["sensor"][0]
    state = str(render(sensor["state"])) if render(sensor["availability"]) else "unavailable"
    return {"state": state, "attributes": {k: render(v) for k, v in sensor["attributes"].items()}}


class DevHarnessTests(unittest.TestCase):
    def test_scenario_count_identity_and_availability(self):
        for name in SCENARIOS:
            with self.subTest(scenario=name):
                actual = snapshot(name)
                warnings = actual["attributes"]["warnings"]
                self.assertIsInstance(warnings, list)
                self.assertEqual(actual["state"], "unavailable" if name == "Sensor unavailable" else str(len(warnings)))
                self.assertEqual(actual["attributes"]["test_scenario"], name)
                self.assertEqual(len({w["id"] for w in warnings}), len(warnings))
                for w in warnings:
                    self.assertTrue(w["id"].startswith("TEST_"))
                    self.assertIn("TEST", w["short_title"])
                    self.assertNotIn("image_url", w)
                    self.assertNotIn("image_urls", w)
                    urls = [link if isinstance(link, str) else link["url"] for link in w.get("reference_links", [])]
                    if "warning_url" in w:
                        urls.append(w["warning_url"])
                    for url in urls:
                        self.assertEqual(urlsplit(url).scheme, "https")
                        self.assertEqual(urlsplit(url).netloc, "example.invalid")
        self.assertEqual(snapshot("unknown")["state"], "unavailable")

    def test_realistic_text_and_independent_image_variants(self):
        for scenario in ("New flood warning", "Update flood warning", "Add heatwave warning", "Severe thunderstorm"):
            for warning in snapshot(scenario)["attributes"]["warnings"]:
                self.assertGreater(len(warning["summary"]), 100)
                self.assertIn("\n\n", warning["details"])
                self.assertIn("\n", warning["safety_advice"])
        base = snapshot("Add heatwave warning")["attributes"]["warnings"][-1]
        for scenario in ("Heatwave with graphics", "Single heatwave graphic", "First graphic missing",
                         "Middle graphic missing", "Heatwave hashed graphic", "Heatwave changed graphic"):
            warning = dict(snapshot(scenario)["attributes"]["warnings"][-1])
            warning.pop("images")
            self.assertEqual(warning, base)
        partial = snapshot("Partial enrichment")["attributes"]["warnings"][0]
        for field in ("summary", "details", "safety_advice", "warning_url", "reference_links"):
            self.assertNotIn(field, partial)

    def test_card_schema_and_offline_source_switching(self):
        dual = snapshot("Dual-source graphics (cached)")["attributes"]["warnings"][0]
        missing = snapshot("Dual-source graphics (missing cache)")["attributes"]["warnings"][0]
        mixed = snapshot("Mixed-area cancellation issue")["attributes"]["warnings"][0]
        self.assertEqual(dual["icon"], "mdi:weather-sunny-alert")
        self.assertEqual(dual["reference_links"], ["https://example.invalid/heat-preparedness"])
        self.assertEqual(dual["images"][0]["cache_status"], "cached")
        self.assertNotEqual(dual["images"][0]["url"], dual["images"][0]["local_url"])
        for key in ("url", "local_url"):
            source = DEV / dual["images"][0][key].removeprefix("/media/local/").replace("bom_alerts_dev/", "media/bom_alerts_dev/")
            self.assertTrue(source.is_file(), source)
        self.assertNotEqual(missing["images"][0]["url"], missing["images"][0]["local_url"])
        self.assertEqual(mixed["issue_type"], "Cancel")
        self.assertEqual(mixed["severity_code"], ["CAN", "SEV"])
        self.assertEqual(snapshot("Mixed-area cancellation issue")["state"], "1")
        self.assertEqual(events(snapshot("Clear warnings"), snapshot("Mixed-area cancellation issue")),
                         [("new", mixed["id"])])

    def test_marine_warning_icon_passes_through_notification_script(self):
        item = snapshot("Marine wind icon")["attributes"]["warnings"][0]
        self.assertEqual(item["type"], "marine_wind_warning")
        self.assertEqual(item["icon"], "mdi:weather-windy")
        data = evaluate(warning=item)[0][1]["data"]
        self.assertEqual(data["notification_icon"], item["icon"])
        self.assertEqual(data["color"], "#546E7A")

    def test_dual_source_notification_uses_cached_local_url(self):
        item = snapshot("Dual-source graphics (cached)")["attributes"]["warnings"][0]
        data = evaluate(warning=item)[0][1]["data"]
        self.assertEqual(data["image"], item["images"][0]["local_url"])
        missing = snapshot("Dual-source graphics (missing cache)")["attributes"]["warnings"][0]
        self.assertEqual(evaluate(warning=missing)[0][1]["data"].get("image"), missing["images"][0]["local_url"])
        # The script validates paths, not file existence. HA media serving is a runtime check.

    def test_dashboard_controls_only_target_test_helper(self):
        dashboard = yaml.safe_load((DEV / "dashboard.yaml").read_text(encoding="utf-8"))
        grid = next(c for c in dashboard["views"][0]["cards"] if c["type"] == "grid")
        options = PACKAGE["input_select"]["bom_alerts_dev_scenario"]["options"]
        self.assertEqual(options, list(SCENARIOS))
        self.assertEqual([c["name"] for c in grid["cards"]], options)
        for c in grid["cards"]:
            action = c["tap_action"]
            self.assertEqual(action["perform_action"], "input_select.select_option")
            self.assertEqual(action["target"], {"entity_id": HELPER})
            self.assertEqual(action["data"]["option"], c["name"])

    def test_development_blueprint_parity_and_guard(self):
        dev = yaml.load((DEV / "bom-warning-notifications-dev.yaml").read_text(encoding="utf-8"), Loader=BlueprintLoader)
        self.assertIn("DEV", dev["blueprint"]["name"])
        self.assertEqual(dev["blueprint"]["input"]["warning_entity"]["selector"]["entity"]["include_entities"], [SENSOR])
        guard = dev["actions"].pop(0)
        predicate = ENV.from_string(guard["if"][0]["value_template"])
        self.assertFalse(predicate.render(source_entity=SENSOR))
        self.assertTrue(predicate.render(source_entity="sensor.production_bom_warnings"))
        self.assertTrue(guard["then"][0]["error"])
        dev["blueprint"] = copy.deepcopy(BLUEPRINT["blueprint"])
        self.assertEqual(dev, BLUEPRINT, "Dev blueprint drifted from production logic")

    def test_lifecycle_path(self):
        flood, heat = "TEST_FLOOD_001", "TEST_HEAT_003"
        cases = [
            ("Clear warnings", "New flood warning", [("new", flood)]),
            ("New flood warning", "Update flood warning", [("updated", flood)]),
            ("Update flood warning", "Repeat unchanged flood", []),
            ("Repeat unchanged flood", "Add heatwave warning", [("new", heat)]),
            ("Add heatwave warning", "Heatwave with graphics", [("updated", heat)]),
            ("Heatwave with graphics", "First graphic missing", []),
            ("First graphic missing", "Middle graphic missing", []),
            ("Middle graphic missing", "Heatwave with graphics", []),
            ("Heatwave with graphics", "Resolve flood - keep heatwave", [("clear", flood)]),
            ("Resolve flood - keep heatwave", "Clear warnings", [("clear", heat)]),
            ("Clear warnings", "Severe thunderstorm", [("new", "TEST_STORM_004")]),
            ("Clear warnings", "Partial enrichment", [("new", flood)]),
        ]
        for before, after, expected in cases:
            with self.subTest(before=before, after=after):
                self.assertEqual(events(snapshot(before), snapshot(after), refresh_image=True), expected)

    def test_cancellation_lifecycle_and_notification_dispatch(self):
        clear = snapshot("Clear warnings")
        active = snapshot("Resolve flood - keep heatwave")
        cancelled = snapshot("Cancelled heatwave only")
        partial = snapshot("Partial heatwave cancellation")
        mixed = snapshot("Flood and cancelled heatwave")
        heat = "TEST_HEAT_003"
        flood = "TEST_FLOOD_001"
        self.assertEqual(cancelled["state"], "1")
        for resolved in (False, True):
            with self.subTest(notify_resolved=resolved):
                opts = {"notify_resolved": resolved}
                self.assertEqual(events(clear, cancelled, **opts), [])
                self.assertEqual(events(None, cancelled, startup=True, **opts), [])
                self.assertEqual(events(cancelled, clear, **opts), [])
                self.assertEqual(events(cancelled, cancelled, **opts), [])
                self.assertEqual(events(clear, partial, **opts), [("new", heat)])
                self.assertEqual(events(clear, mixed, **opts), [("new", flood)])
                self.assertEqual(events(cancelled, active, **opts), [("new", heat)])
                self.assertEqual(events(active, cancelled, replace_previous=False, **opts), [])
                original_calls, _ = run(clear, active, **opts)
                calls, extra = run(active, cancelled, **opts, additional_actions=[{"action": "light.turn_on"}])
                self.assertEqual(extra, [])
                self.assertEqual(len(calls), 1)
                self.assertEqual(calls[0]["warning_event"], "clear")
                original = evaluate(**original_calls[0])[0][1]
                cleared = evaluate(**calls[0])[0][1]
                self.assertEqual(cleared, {"message": "clear_notification", "data": {"tag": original["data"]["tag"]}})

    def test_material_change_scenarios(self):
        flood, heat = "TEST_FLOOD_001", "TEST_HEAT_003"
        for before, after, expected in (
            ("Update flood warning", "Renew flood unchanged", []),
            ("Renew flood unchanged", "Change flood safety advice", []),
            ("Change flood safety advice", "New issue with safety advice", [("updated", flood)]),
            ("Heatwave with graphics", "Heatwave hashed graphic", []),
            ("Heatwave hashed graphic", "Heatwave changed graphic", []),
        ):
            with self.subTest(before=before, after=after):
                self.assertEqual(events(snapshot(before), snapshot(after)), expected)
        self.assertEqual(events(snapshot("Renew flood unchanged"), snapshot("Change flood safety advice"),
                                require_new_issue_for_updates=False), [("updated", flood)])
        self.assertEqual(events(snapshot("Heatwave hashed graphic"), snapshot("Heatwave changed graphic"),
                                require_new_issue_for_updates=False), [("updated", heat)])
        for scenario in ("Heatwave hashed graphic", "Heatwave changed graphic"):
            image = snapshot(scenario)["attributes"]["warnings"][-1]["images"][0]
            asset = DEV / "media/bom_alerts_dev" / image["url"].rsplit("/", 1)[-1]
            self.assertEqual(asset.stem, hashlib.sha256(asset.read_bytes()).hexdigest()[:16])
        self.assertEqual(events(snapshot("Clear warnings"), snapshot("Restore flood and heatwave"),
                                excluded_warning_types=["heatwave_warning"]), [("new", flood)])

    def test_location_filter_synthetic_scenarios(self):
        clear = snapshot("Clear warnings")
        mixed = snapshot("Location filter - mixed places")
        excluded = snapshot("Location filter - exclusion change")
        generic = snapshot("Location filter - generic district")
        coast = "TEST_LOC_COAST_100"
        inland = "TEST_LOC_INLAND_101"
        self.assertEqual(mixed["state"], "3")
        self.assertEqual(events(clear, mixed, include_locations=["Noosa Heads"]), [("new", coast)])
        self.assertEqual(events(clear, mixed, include_locations=["Gympie"]), [("new", inland)])
        self.assertEqual(events(clear, mixed, exclude_locations=["Gympie"]),
                         [("new", coast), ("new", "TEST_LOC_GENERIC_102")])
        self.assertEqual(events(mixed, excluded, include_locations=["Noosa Heads"],
                                exclude_locations=["Gympie"]), [("clear", coast)])
        self.assertEqual(events(excluded, mixed, include_locations=["Noosa Heads"],
                                exclude_locations=["Gympie"]), [("new", coast)])
        self.assertEqual(events(clear, generic, include_locations=["Noosa Heads"]), [])

    def test_unavailability_recovery_and_startup(self):
        before, after = snapshot("Heatwave with graphics"), snapshot("Sensor unavailable")
        self.assertEqual(events(before, after), [])
        recovered = snapshot("Restore flood and heatwave")
        expected = [("new", "TEST_FLOOD_001"), ("new", "TEST_HEAT_003")]
        self.assertEqual(events(after, recovered), [])
        self.assertEqual(events(after, recovered, resend_on_recovery=True), expected)
        self.assertEqual(events(None, recovered, startup=True), [])
        self.assertEqual(events(None, recovered, startup=True, resend_on_recovery=True), expected)

    def test_image_assets_and_notification_payload(self):
        for scenario in ("Single heatwave graphic", "Heatwave with graphics", "First graphic missing", "Middle graphic missing"):
            warnings = snapshot(scenario)["attributes"]["warnings"]
            images = warnings[-1]["images"]
            with self.subTest(scenario=scenario):
                sequences = [i["sequence"] for i in images]
                self.assertEqual(sequences, sorted(set(sequences)))
                for image in images:
                    self.assertTrue(image["url"].startswith("/media/local/bom_alerts_dev/"))
                    asset = DEV / "media/bom_alerts_dev" / image["url"].rsplit("/", 1)[-1]
                    self.assertTrue(asset.read_bytes().startswith(b"\x89PNG\r\n\x1a\n"))
                calls, _ = run(snapshot("Add heatwave warning"), snapshot(scenario), refresh_image=True)
                payload = evaluate(**calls[0])[0][1]
                self.assertEqual(payload["data"]["image"], images[0]["url"])
        self.assertEqual([i["sequence"] for i in snapshot("First graphic missing")["attributes"]["warnings"][-1]["images"]], [2, 3])
        self.assertEqual([i["sequence"] for i in snapshot("Middle graphic missing")["attributes"]["warnings"][-1]["images"]], [1, 3])


if __name__ == "__main__":
    unittest.main()
