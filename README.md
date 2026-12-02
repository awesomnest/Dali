# DALI

**Self-hosted household food management, meal planning and shopping assistance.**

DALI (Dalí × deli) is an Awesomnest companion to [MONET](https://github.com/awesomnest/monet). It is independently usable, optionally integrates with MONET, and adds AI only after a complete local food-management foundation.

**Status: M0 E0.2 in progress; security and deployment verification are incomplete.**

The workspace contains a NestJS API and Vue shell. With Node 26.14 or later in the 26.x line and npm, run `npm ci`, `npm run build`, and `npm test`. The API exposes `/health`, `/ready`, and `/docs`; the web development server is started with `npm run dev:web`. Database migration and deployment require PostgreSQL and authenticated Redis. On a new TrueNAS install, use the setup code from `config/api.env` to claim the server in the browser. See [deployment and recovery](deploy/README.md) for configuration, bootstrap, HTTPS, upgrades and recovery. The E0.1 and E0.2 verification gaps are recorded in [traceability](docs/TRACEABILITY.md).

- [TrueNAS dev releases and deployment](deploy/truenas/README.md)
- [Product vision](docs/PRODUCT_VISION.md)
- [Requirements index](docs/REQUIREMENTS.md) and [roadmap](docs/ROADMAP.md)
- [System design](docs/architecture/SYSTEM_DESIGN.md), [data model](docs/architecture/DATA_MODEL.md), [privacy](docs/architecture/PRIVACY.md), [AI](docs/architecture/AI_ARCHITECTURE.md), [MONET integration](docs/architecture/MONET_INTEGRATION.md)
- [Testing strategy](docs/TESTING.md), [traceability](docs/TRACEABILITY.md), [stretch goals](docs/STRETCH_GOALS.md)
- [Synthetic household example](docs/examples/HOUSEHOLD_CONFIGURATION.md)
- [Contribution guide](CONTRIBUTING.md) and [agent instructions](AGENTS.md)

License: AGPL-3.0-only. See [LICENSE](LICENSE).
