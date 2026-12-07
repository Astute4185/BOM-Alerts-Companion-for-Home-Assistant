# BOM Alerts Companion for Home Assistant

An independent companion to the Bureau of Meteorology (BOM) integration for Home Assistant, designed to make Australian weather warnings easier to receive, view and manage.

The project extends the existing warning sensor with configurable notifications, automation and interactive dashboard cards. It does not replace the BOM integration or make additional requests to BOM.

> **Development status:** Notification blueprints are implemented and undergoing runtime validation. Badge, compact, summary and detailed dashboard modes are available for development testing; warning graphics and river-height tables are implemented for development testing; HACS distribution is planned.

## Project components

| Component | Purpose | Status |
| --- | --- | --- |
| Notification automation | Detect new, revised and resolved warnings and trigger configured actions. | Available for testing |
| Notification script | Format and deliver reusable mobile notifications with optional graphics and dashboard navigation. | Available for testing |
| Dashboard card | Display warning summaries, detailed information and safety advice through a visual card editor. | Available for development testing |
| Development harness | Simulate warning scenarios without modifying live BOM sensors. | Available for development |

## Getting started

You will need Home Assistant with the Bureau of Meteorology custom integration and an enabled warning sensor. Mobile notifications also require the Home Assistant Companion App on the intended devices.

**[Install and configure the notification blueprints →](blueprints/README.md)**

Normal notification setup uses the native Home Assistant GUI and does not require manual YAML editing, additional helpers or a custom dashboard card. Import the two blueprints directly into Home Assistant; HACS installation is not currently available for this project.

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

The card supports badge, compact, summary and detailed layouts, configurable appearance, visibility and header navigation, expandable warning information, safety advice and a visual configuration editor. Image galleries and structured river-height observations are available for development testing. Standard Home Assistant Sections and Masonry dashboards are the target, with optional Bubble Card compatibility. See the [dashboard card guide](docs/dashboard-card.md) for development installation and testing.

Native Home Assistant support comes first. Bubble Card will not be a required dependency, and notifications and the dashboard card will work independently.

## Documentation

| Guide | Description |
| --- | --- |
| [Notification blueprints](blueprints/README.md) | Installation, configuration, notification behaviour and troubleshooting. |
| [Dashboard card](docs/dashboard-card.md) | Development installation, configuration and card tests. |
| [Data schema](docs/data-schema.md) | Warning sensor contract and optional enrichment. |
| [Development setup](docs/development.md) | Development environment and quality tooling. |
| [Development harness](dev/warning-harness/README.md) | Synthetic warning scenarios and native Home Assistant testing. |
| [Notification script reference](docs/notification-template.md) | Technical script contract and implementation notes. |
| [Notification automation reference](docs/notification-automation.md) | Lifecycle logic and technical validation. |

## Roadmap

| Phase | Deliverable | Status |
| --- | --- | --- |
| v0.1 | Data contract, fixtures and quality tooling | Implemented |
| v0.2–v0.3 | Notification script and automation | Implemented; runtime validation in progress |
| Development milestone | Synthetic warning test harness | Available for testing |
| v0.4–v0.5 | Dashboard card, visual editor and detailed warning presentation | Implemented; runtime validation in progress |
| v0.6 | Warning graphics, carousel and slideshow | Implemented; runtime validation pending |
| v0.7 | Flood observations | Implemented; runtime validation pending |
| v0.8 | Badge, appearance, visibility and layout compatibility | Implemented; runtime validation pending |
| v0.9 | End-to-end release validation | Planned |
| v1.0 | Public release and planned HACS card distribution | Planned |

## Contributing

Report defects and feature requests through GitHub issues. Include your Home Assistant and BOM integration versions, expected behaviour and actual behaviour. For notification issues, include a sanitised automation or script trace where relevant.

Keep changes focused, use synthetic or authorised fixtures and follow the [development setup](docs/development.md). Run the relevant linting, formatting, TypeScript and unit-test checks before submitting a pull request. Review functionality, simplicity and release readiness before merging.

Do not include live restricted BOM bulletin content, graphics, credentials, private device identifiers or unredacted Home Assistant traces in public issues or test fixtures.

## Acknowledgements and disclaimer

Weather warning data is supplied by the user's installed Bureau of Meteorology integration. This project is independent of the Bureau of Meteorology and Home Assistant and does not imply their endorsement. It provides supplementary notification and presentation functionality, not guaranteed emergency alert delivery. Always consult [official BOM warnings](https://www.bom.gov.au/weather-and-climate/warnings-and-alerts) and relevant emergency authorities for safety-critical decisions.

Use and distribution of BOM data and graphics remain subject to applicable source terms and permissions. This repository does not grant rights to redistribute third-party warning content.

Project licensing is governed by the repository's `LICENSE` file.
