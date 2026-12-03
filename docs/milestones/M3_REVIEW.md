# M3 maintainer review

**Decision: pending.** M2 was approved in the coordinator conversation. MONET's scoped service was merged in [PR #15](https://github.com/awesomnest/monet/pull/15); the [updated audit](M3_MONET_LIVE_CONTRACT.md) pins the merged contract. DALI implementation and verification are ongoing.

| Requirement | Implemented | Open acceptance |
|---|---|---|
| MON-001 | Explicit consent, encrypted connection, admin setup/test/disconnect and bounded transport. | Live MONET/OpenAPI verification, scheduling, retries and cross-process/in-flight revocation remain open. |
| MON-002 | Purchase pages stage atomically with cursors; mapped review confirmation adds stock or compensating corrections. | Catalogue pages and explicit mappings are tested synthetically. Live service and full M2 upgrade verification, rebootstrap and automatic reconciliation remain open. |
| MON-003 | Manual review and compensating ledger entries. | Confirm/import convergence, concurrent confirmation and unrelated local purchases depend on the scheduled M4 local confirmation path and additional integration checks. |
| MON-004 | Read prices and offers on demand, preserve coverage and return unknown when evidence is unavailable. | Live service verification and insufficient coverage policy remain open. |
| MON-005 | Merged source contract and synthetic fixtures pinned to MONET revision 9ec76e5. | Generated OpenAPI and supported running instance still require verification. |

Verification: lint, build, 34 API unit tests, four web unit tests, nine PostgreSQL integration checks, a separate catalogue PostgreSQL test, four mocked MONET browser checks and an 18-test Compose run passed. The Compose run predates the catalogue UI and mapping changes. The first combined database run had a shared-fixture collision; separate databases resolved it. No actual MONET instance or generated OpenAPI has been verified.

M3 is not complete. Do not approve the gate until remaining acceptance evidence and checks are reviewed. M4 remains gated on a separate maintainer decision.
