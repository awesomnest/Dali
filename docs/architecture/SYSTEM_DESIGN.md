# System design (design baseline; implementation details subject to ADR)

## Components and trust boundaries

```mermaid
flowchart LR
  U[Household PWA] --> API[NestJS REST API]
  API --> DB[(PostgreSQL / Prisma)]
  API --> Q[Redis / BullMQ]
  Q --> W[Local workers]
  W --> DB
  W --> M[Optional MONET API]
  W --> C[Optional Google Calendar]
  W --> P[Weather and offer sources]
  W --> G[AI context privacy gateway]
  G --> A[Optional AI provider]
  DB --> B[Encrypted backup / optional rclone]
```

DALI owns all domain records. External adapters are optional and replaceable. Workers process imports, outbox, reminders, scheduled planning and reconciliation with stable job IDs, bounded retries, timeouts, dead-letter/visible failure state. DB transactions protect invariant-changing operations. Redis is not authoritative. No external service may be required to use core features.

## Modules

Auth/users/household; settings/onboarding; ingredient & product catalogue; inventory & batches; recipe/version/import; planning/attendance/dependencies; shopping/purchases; feedback; MONET adapter; calendar rules; seasonal/weather/promotions; events/harvest; AI gateway/orchestrator; notifications; PWA sync; backup/export. Cross-module API contracts and transactions reviewed at M0/M2. Data access stays server-side; UI never enforces authorization alone.

## Business invariants

- One household initially, schema boundaries allow future isolation without shipping multi-tenant features.
- Reservations reduce available quantity, not physical stock; execution produces actual consumption and stored outputs. No negative or invalid physical stock hidden by estimates. Ledger is append-only with compensation; fixed precision and explicit units.
- Recipe base versions immutable; execution references exact version and actual portions, independently of attendance. Shared prep DAG must be acyclic; actual yield drives downstream allocations.
- Plan revisions optimistic concurrency; approval of a revision by one adult; after-edit revalidation; manual list edits retained. Offline operations carry idempotency key and version.
- Purchase import and shopping confirmation converge to one source event, ambiguous reconciliation reviewed. No persistent independent price history.
- Scheduled/flexible/staples modes; continuous history across plan boundaries. Estimate only residual unlogged consumption; retrospective confirmation compensates estimates.
- Settings stored structurally; AI Markdown derived, minimal and read-only; outputs drafts with validation. Mandatory rule conflict surfaced rather than silently ignored.

## Deployment

Align with MONET's NestJS/Prisma/Postgres/Redis/Vue stack, Docker Compose, local development, reverse proxy, health/readiness and independent credentials. Prefer same conventions (Node 22/npm 11 in current MONET docs) but pin actual DALI versions in M0 after compatibility review. No shared runtime database or auth. Use separate migrator and restricted runtime DB roles; non-root containers and encrypted backup. Document network isolation, upgrades, restores and environment configuration.

## Open design work

Finalize schema/API routes, provider scopes, data retention, estimator calibration, food safety references, promotion adapters and offline conflict strategy in respective epics. These are not verified implementation claims.
