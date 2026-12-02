# Testing strategy

Use synthetic data only. M0 establishes commands (intended MONET-style npm run lint, npm test, npm run test:e2e, npm run build), CI, throwaway DB schemas, Redis and network-isolated test stack. E0.1 provides `npm test` for API checks and `npm run build` for both workspaces. Database integration requires a fresh dedicated migrated database and the test URLs described in the API test. Full deployment and offline evidence remains pending in traceability.

| Layer | Coverage |
|---|---|
| Unit/domain | Units, portions, decimal arithmetic, ledger invariants, confidence/residual estimates, recurrence/DST, DAG, prices/offer comparability, validation |
| API integration | RBAC, transaction atomicity, optimistic concurrency, idempotency, import/reconciliation, recipe versioning, plan approval, backup restore |
| Browser E2E | Quick/full onboarding, household settings, planning/editing/approval, shopping adjustments, execution/feedback, seasonal events, dashboard, EN/SK and responsive accessibility |
| Contracts | MONET, calendar, weather/offer, AI mocks and supported real-instance checks; unavailable/expired responses and schema drift |
| Privacy/security | No-internet core, secret scans, SSRF/import injection, role/child access, consent and outgoing payload allowlists, cache logout, rate limiting, backup tamper, dependency/image scans |
| PWA | Airplane-mode shopping, reload persistence, retry/idempotency, concurrent edits, stale cache labels |
| Operations | Clean deploy, migration, upgrades, restart and restore into empty instance; remote backup encrypted |

## Cross-domain acceptance scenarios

- Two adults and three child profiles, four standard portions, variable office/guest counts; flexible breakfasts and fixed Sunday meal. Approve with one adult, second edits, list manual changes retained.
- Slow roast creates batch for two distinct later meals; actual yield less than planned; reschedule/shortage shown; no ingredient double count, storage dates preserved.
- Mixed breakfast logs main group actual portions; residual estimate only remaining people; late confirmation compensates estimate. Weekly exception check corrects low-confidence flour.
- MONET import/confirm in either order; repeated/corrected receipt; nonfood ignored. Disconnected mode works. Discount standalone advertised only; MONET history enables DALI value assessment.
- Special event ahead reserves pantry goods; anticipated harvest not counted until confirmation. Limited freezer constrains bulk.
- High-rated convenience dish cannot dominate weekly variety; invalid AI output fails validation; no AI or calendar personal data leakage; manual fallback.

Link concrete test cases and PR evidence to every requirement in TRACEABILITY.md. Before milestone completion verify acceptance criteria, regressions, docs and security; record skipped/blocked tests explicitly, not as passes.
