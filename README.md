# BOM Alerts Companion for Home Assistant

An independent companion to the Bureau of Meteorology (BOM) integration for Home Assistant, designed to make Australian weather warnings easier to receive, view and manage.

The project extends the existing warning sensor with configurable notifications, automation and interactive dashboard cards. It does not replace the BOM integration or make additional requests to BOM.

> **Release status:** `v1.2.0-beta.1` is a beta testing baseline, not a verified production release. HACS packaging is available, but Home Assistant native notifications and device behaviour still require acceptance testing. Install this beta only in a controlled test environment.

![Four BOM Alerts card modes rendered with synthetic flood-warning data in a standalone browser](docs/images/card-preview.png)

*Standalone preview of the actual card, with simulated Home Assistant styling and synthetic data. Not a live warning.*

## Project components

| Component | Purpose | Status |
| --- | --- | --- |
| Notification automation | Detect new, revised and resolved warnings and trigger configured actions. | Implemented |
| Notification script | Format and deliver reusable mobile notifications with optional graphics and dashboard navigation. | Implemented |
| Dashboard card | Display warning summaries, detailed information and safety advice through a visual card editor. | Implemented |
| Development harness | Simulate warning scenarios without modifying live BOM sensors. | Available for development |

## Installation

You need Home Assistant, an installed [Bureau of Meteorology integration](https://github.com/Astute4185/bureau_of_meteorology) with an enabled warning sensor, and HACS if you want the dashboard card. Extended warning content requires a compatible integration exposing the [warning data schema](docs/data-schema.md). The minimum supported Home Assistant version is still being established.

### Dashboard card (HACS)

1. Open HACS → menu → **Custom repositories**.
2. Enter `https://github.com/Astute4185/BOM-Alerts-Companion-for-Home-Assistant` and select **Dashboard**.
3. Add **BOM Alerts Companion** and download a published version from HACS.
4. Refresh the Home Assistant frontend. Edit a dashboard, select **Add card**, and search for **BOM Alerts Card**. Select your warning sensor and presentation mode.

If the repository is not installable, check [GitHub Releases](https://github.com/Astute4185/BOM-Alerts-Companion-for-Home-Assistant/releases) for the `bom-alerts-card.js` asset. A source archive alone is not an installable card. See the [installation and upgrade guide](docs/installation.md) for resource migration, updates, rollback and troubleshooting. No manual JavaScript build or YAML editing is needed for HACS installation. The project is not yet in the default HACS catalogue.

### Optional notification blueprints

Install the script and automation separately through Home Assistant's blueprint import GUI. HACS does not install or update these blueprints. The Home Assistant Companion App is required for mobile notifications.

**[Install and configure the notification blueprints →](blueprints/README.md)**

The card and notification system work independently. Neither requires the development harness or Bubble Card.

## How it works

```mermaid
flowchart TD
    A[BOM integration] --> B[Warning sensor]
    B --> C[Notification automation]
    C --> D[Notification script]
    D --> E[Mobile notifications]
    C --> F[Optional household actions]
    B --> G[Warnings dashboard card]
    E -->|Optional tap destination| H[Home Assistant dashboard]
    G --> H
```

The BOM integration remains the source of warning data. The companion consumes that data, keeps notification processing separate from presentation and does not require a dashboard to be open.

## Dashboard experience

The card supports badge, compact, summary and detailed layouts, configurable appearance, visibility and header navigation, expandable warning information, safety advice and a visual configuration editor. Image galleries and structured river-height observations appear when the source provides them. Standard Home Assistant Sections and Masonry dashboards are the target, with optional Bubble Card compatibility. See the [dashboard card guide](docs/dashboard-card.md) for configuration and development testing.

Native Home Assistant support comes first. Bubble Card will not be a required dependency, and notifications and the dashboard card will work independently.

## Documentation

| Guide | Description |
| --- | --- |
| [Installation and updates](docs/installation.md) | HACS setup, resource migration, upgrades, rollback and troubleshooting. |
| [Notification blueprints](blueprints/README.md) | Installation, configuration, notification behaviour and troubleshooting. |
| [Dashboard card](docs/dashboard-card.md) | Card configuration, manual development installation and tests. |
| [Release packaging](docs/release-packaging.md) | Maintainer publishing and recovery. |
| [Release assurance](docs/release-assurance.md) | Acceptance checklist and security review. |
| [Data schema](docs/data-schema.md) | Warning sensor contract and optional enrichment. |
| [Development setup](docs/development.md) | Development environment and quality tooling. |
| [Development harness](dev/warning-harness/README.md) | Synthetic warning scenarios and native Home Assistant testing. |
| [Notification script reference](docs/notification-template.md) | Technical script contract and implementation notes. |
| [Notification automation reference](docs/notification-automation.md) | Lifecycle logic and technical validation. |

## Release readiness

The feature set is implemented. HACS packaging and regression checks are in place; native Home Assistant installation, production sensor compatibility, notification delivery and default catalogue acceptance must still be validated. See the [release assurance checklist](docs/release-assurance.md).

## Contributing

Report defects and feature requests through GitHub issues. Include your Home Assistant and BOM integration versions, expected behaviour and actual behaviour. For notification issues, include a sanitised automation or script trace where relevant.

Keep changes focused, use synthetic or authorised fixtures and follow the [development setup](docs/development.md). Run the relevant linting, formatting, TypeScript and unit-test checks before submitting a pull request. Review functionality, simplicity and release readiness before merging.

Do not include live restricted BOM bulletin content, graphics, credentials, private device identifiers or unredacted Home Assistant traces in public issues or test fixtures.

## Acknowledgements and disclaimer

Weather warning data is supplied by the user's installed Bureau of Meteorology integration. This project is independent of the Bureau of Meteorology and Home Assistant and does not imply their endorsement. It provides supplementary notification and presentation functionality, not guaranteed emergency alert delivery. Always consult [official BOM warnings](https://www.bom.gov.au/weather-and-climate/warnings-and-alerts) and relevant emergency authorities for safety-critical decisions.

Use and distribution of BOM data and graphics remain subject to applicable source terms and permissions. This repository does not grant rights to redistribute third-party warning content.

Project licensing is governed by the repository's `LICENSE` file.


### v1.2.0-beta.2 named-location filters

Cards and the Monitor Warnings automation support independent named-place include/exclude
lists, configured through the GUI or YAML. Exclusions override inclusions. These filters
match *explicit place-name mentions*, not geographic containment; a town absent from a
regional warning's text cannot be inferred. See
[card configuration](docs/dashboard-card.md) and
[notification automation](docs/notification-automation.md).
