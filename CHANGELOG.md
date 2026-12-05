# Changelog

All notable changes are documented here following [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Versioning follows [VERSIONING.md](docs/VERSIONING.md). No application release has been published.

## [Unreleased]

### Added
- Record independent adult meal feedback and reheating notes, with local-date cooking history and rating-aware discovery.
- Calculate and edit shared shopping lists, confirm actual purchases, review stock exceptions and discover recipes locally.
- Plan reusable preparations and record cooking executions with fixed-precision portions, attendance, inventory deductions and compensating corrections.
- Add revisioned household meal plans with flexible choices, recurrence and collaborative approval.
- Add an optional MONET food-service connection with encrypted credentials, catalogue and purchase sync, explicit reconciliation, scheduled sync, recovery, and on-demand prices and offers.
- Add E0.1 Vue shell, database roles and initial migration, admin bootstrap, authenticated queue, and Compose deployment scaffolding. Deployment gate remains open pending full verification.
- Add a bilingual recipe library with versioned editing, reviewed imports, shareable exports, portion scaling, and personal display preferences.
- Track inventory events, transfers, reservations, prepared batches, stock confidence, and storage warnings in English and Slovak.
- Add a bilingual ingredient catalogue with commercial product and package mappings, review of uncertain matches, and fixed-precision quantity and yield conversions.
- Save and resume quick or comprehensive household setup. Edit household and personal preferences, review mandatory rule conflicts, and configure shopping, equipment, cooking limits, and storage in English or Slovak.
- Manage local household accounts, linked and non-login member profiles, dietary settings, and meal attendance in English and Slovak. Attendance includes meal-specific guests and shows headcount separately from recipe portion equivalents.
- Claim a fresh server in the browser with a local setup code and recover an existing admin password from the host.
- Publish digest-pinned dev releases after CI passes on main, with a TrueNAS custom app and scheduled updater.
- Renew short-lived access sessions with rotating, bounded refresh cookies and cross-tab coordination.
- Add M0 CI commands, evidence policy, integration and deployment checks, and a maintainer review checklist.
- Add local rotating sessions, CSRF defenses, role checks and audited privacy settings, plus a bilingual sign-in shell with theme selection. E0.2 verification remains in progress.
- Initial NestJS API workspace with liveness and dependency readiness endpoints, validated connection settings, OpenAPI documentation, configuration tests, and a non-root container image.
- Product vision, requirements, architecture, milestone epics, traceability, test strategy and synthetic example.
### Changed
- Align the bilingual household workspace with MONET-inspired emerald tokens, route-based navigation, responsive rail and dock, and a shared account menu. Preserve deep links in the bundled TrueNAS server.
- Define semantic version bumps for every pull request to main and check version consistency in CI.
- Serve the TrueNAS web UI and API directly over LAN HTTP from one image, and publish paste-ready Custom App YAML with persistent datasets and a separate NAS port.
- Upgrade the workspace, images and CI actions. Use Prisma 7 with one initial PostgreSQL baseline and a patched Effect dependency.
- Limit sessions to 15 minutes, scope login throttling by client, and harden proxy browser headers.
- Align project licensing with the agreed AGPL-3.0-only foundation.
