# DALI

**Self-hosted household food management, meal planning and shopping assistance.**

DALI (Dalí × deli) is an Awesomnest companion to [MONET](https://github.com/awesomnest/monet). It is independently usable, optionally integrates with MONET, and adds AI only after a complete local food-management foundation.

**Status: M0 approved. M1 E1.1 merged. E1.2 is in maintainer review.**

The workspace contains a NestJS API and Vue app. With Node 26.14 or later in the 26.x line and npm, run `npm ci`, `npm run build`, and `npm test`. The API exposes `/health`, `/ready`, and `/docs`. Start the web development server with `npm run dev:web`. Database migration and deployment require PostgreSQL and authenticated Redis. On a new TrueNAS install, use the setup code from `config/api.env` to claim the server in the browser. See [deployment and recovery](deploy/README.md) for configuration, bootstrap, HTTPS, upgrades and recovery. See [traceability](docs/TRACEABILITY.md) for verification results.

## Household management

Administrators can name the household, create login accounts, and link accounts to member profiles. Administrators and adults can manage members and attendance. A profile can represent someone who has no login. Child accounts can sign in with their own language preference and have no access to household management.

Set each member's portion equivalent and default meal participation. On the attendance screen, select a date and meal to review the defaults, then save an override to account for absences or temporary guests. The app shows how many people are served and the total recipe portion equivalents separately. Attendance overrides apply to the selected date and meal.

Use quick or comprehensive setup to configure preferences while connected to the local DALI server. Skip steps or return to them later. The household settings editor remains available after setup. Administrators and adults can edit household preferences and their own personal preferences from the same workspace.

- [TrueNAS dev releases and deployment](deploy/truenas/README.md)
- [Product vision](docs/PRODUCT_VISION.md)
- [Requirements index](docs/REQUIREMENTS.md) and [roadmap](docs/ROADMAP.md)
- [System design](docs/architecture/SYSTEM_DESIGN.md), [data model](docs/architecture/DATA_MODEL.md), [privacy](docs/architecture/PRIVACY.md), [AI](docs/architecture/AI_ARCHITECTURE.md), [MONET integration](docs/architecture/MONET_INTEGRATION.md)
- [Testing strategy](docs/TESTING.md), [traceability](docs/TRACEABILITY.md), [stretch goals](docs/STRETCH_GOALS.md)
- [Synthetic household example](docs/examples/HOUSEHOLD_CONFIGURATION.md)
- [Contribution guide](CONTRIBUTING.md) and [agent instructions](AGENTS.md)

License: AGPL-3.0-only. See [LICENSE](LICENSE).

See the [changelog](CHANGELOG.md) for user-facing changes and [versioning rules](docs/VERSIONING.md) for PR version bumps.
