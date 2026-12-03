# Changelog

All notable changes are documented here following Keep a Changelog. No application release yet.

## [Unreleased]

- Add E0.1 Vue shell, database roles and initial migration, admin bootstrap, authenticated queue, and Compose deployment scaffolding. Deployment gate remains open pending full verification.

### Added
- Add opt-in scheduled MONET synchronization, safe feed rebootstrap, and explicit local purchase reconciliation with compensating ledger entries.
- Allow administrators to restart MONET feeds while preserving stock and marking previously imported data unverified until seen again.
- Add opt-in MONET v1 connection setup, purchase review with compensating inventory entries, and on-demand food prices and offers. Live compatibility and automatic synchronization remain in progress.
- Add a disabled MONET price assessment boundary and strict offer projection; unsupported history and coverage remain unknown.
- Record M2 maintainer approval and pin the MONET 0.4.0 contract audit; expose disabled connector status and conservative synthetic food-line reconciliation while scoped service access is unavailable.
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
- Serve the TrueNAS web UI and API directly over LAN HTTP from one image, and publish paste-ready Custom App YAML with persistent datasets and a separate NAS port.
- Upgrade the workspace, images and CI actions. Use Prisma 7 with one initial PostgreSQL baseline and a patched Effect dependency.
- Limit sessions to 15 minutes, scope login throttling by client, and harden proxy browser headers.
- Align project licensing with the agreed AGPL-3.0-only foundation.
