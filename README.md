# DALI

**Self-hosted household food management, meal planning and shopping assistance.**

DALI (Dalí × deli) is an Awesomnest companion to [MONET](https://github.com/awesomnest/monet). It is independently usable, optionally integrates with MONET, and adds AI only after a complete local food-management foundation.

**Status: M0 foundation in progress. The API currently exposes a local health endpoint.**

For local API development, install Node.js 22 or newer and npm, run `npm ci`, and configure `DATABASE_URL` and `REDIS_URL` using `.env.example` as a reference. Supply authenticated PostgreSQL and Redis instances, then run `npm run build` and `npm start` with those variables exported. The API listens on `127.0.0.1:3000` by default. `/health` reports process liveness, `/ready` checks both dependencies, and `/docs` serves the OpenAPI interface. Run `npm test` for the configuration checks. Container orchestration, migrations, database roles, and deployment services are still pending.

- [Product vision](docs/PRODUCT_VISION.md)
- [Requirements index](docs/REQUIREMENTS.md) and [roadmap](docs/ROADMAP.md)
- [System design](docs/architecture/SYSTEM_DESIGN.md), [data model](docs/architecture/DATA_MODEL.md), [privacy](docs/architecture/PRIVACY.md), [AI](docs/architecture/AI_ARCHITECTURE.md), [MONET integration](docs/architecture/MONET_INTEGRATION.md)
- [Testing strategy](docs/TESTING.md), [traceability](docs/TRACEABILITY.md), [stretch goals](docs/STRETCH_GOALS.md)
- [Synthetic household example](docs/examples/HOUSEHOLD_CONFIGURATION.md)
- [Contribution guide](CONTRIBUTING.md) and [agent instructions](AGENTS.md)

License: AGPL-3.0-only. See [LICENSE](LICENSE).
