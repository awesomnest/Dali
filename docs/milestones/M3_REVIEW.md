# M3 maintainer review

**Decision: approved by the maintainer in the coordinator conversation on 4 December 2026.** M2 was approved in the coordinator conversation. MONET's scoped service and administrator setup are merged in PRs #15 and #16; [the pinned audit](M3_MONET_LIVE_CONTRACT.md) records the verified 0.4.1 contract. See [traceability](../TRACEABILITY.md) for requirement-specific tests.

| Requirement | Evidence and remaining review |
|---|---|
| MON-001 | Explicit consent, encrypted setup, admin-only status/test/disconnect, bounded transport and opt-in persistent scheduling. An in-flight request in a different API process may finish after disconnect; revision and credential checks prevent its page from committing. |
| MON-002 | Purchase and catalogue pages commit atomically with cursors; explicit mapping and review, compensating corrections and recovery are tested. Rebootstrap preserves local records and flags rows absent from MONET's initial snapshot for manual investigation. |
| MON-003 | Explicit one-to-one linking handles both arrival orders, competing claims and compensations. Automatic matching by product, store and purchase date is not available because existing local inventory events do not contain those fields; generated shopping confirmation remains in M4. |
| MON-004 | Price and offer retrieval is on demand; missing or incomparable history is unknown. Price snapshot changes restart retrieval. Full offer assessment remains in M5. |
| MON-005 | Generated OpenAPI and synthetic responses were checked against an isolated MONET 0.4.1 instance. The real DALI transport, feed staging, confirmation, price/offer retrieval and revocation were exercised over local HTTP using synthetic credentials. HTTPS on the production MONET instance was checked without credentials; authenticated production use was not tested. |

## Verification

The production endpoint returned 401 without a credential over verified HTTPS. The isolated MONET food-service suite passed 7 tests. Node 26 lint and build, 35 API and four web unit tests, 16 PostgreSQL/Redis integration checks, a separate MONET authorization security check, the dependency audit (zero vulnerabilities), and all 20 Compose/Chromium checks passed. The synthetic MONET HTTP probe used disposable databases. One initial upgrade check was corrected to allow narrowly scoped cursor deletion for recovery, then the full suite passed. A prior deployment run used mismatched test and image revisions; the corrected run passed. The test environment is synthetic and does not use household data or production credentials.

The maintainer approved M3 in the coordinator conversation. M4/M5 integration items remain scheduled for their respective milestones.
