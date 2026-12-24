# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-02

### Added

- Ofgem price cap device for the chosen region, payment method and electricity meter: electricity and gas unit rates, daily standing charges and typical annual bills (£, VAT included), read from Ofgem's published workbook with a dependency-free XLSX reader.
- Scene trigger "Price cap changed" (new quarterly period), scene action "Refresh the price cap", dashboard widget "Energy price cap" and the "Check the Ofgem data" button.
- Manifest texts and documentation in English, French, German and Spanish; the integration is limited to Great Britain (`countries: ["GB"]`) and uses the cloud transport only.
- Cover image drawn for the integration.

### Removed

- The template's demo devices, Open-Meteo weather driver, demo scene trigger, action and widget.

[Unreleased]: https://github.com/gboulvin/gladys-uk-energy-price-cap-ofgem/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-uk-energy-price-cap-ofgem/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-uk-energy-price-cap-ofgem/releases/tag/v1.1.0
