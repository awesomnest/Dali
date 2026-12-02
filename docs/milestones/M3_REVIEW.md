# M3 maintainer review

**Decision: blocked.** M2 was approved in the coordinator conversation on 2 December 2026. DALI's two M3 topic branches document and enforce a disabled boundary for the pinned MONET revision. The MON-001 through MON-005 acceptance criteria cannot be signed off as complete until MONET publishes a dedicated read-only food service contract and a supported instance passes contract tests.

| Requirement | Verified locally | Blocking evidence |
|---|---|---|
| MON-001 | Admin-only capability status, default disabled state and endpoint policy. | No scoped revocable service credential; connection, scheduling, revoked access and live sync unavailable. |
| MON-002 | Synthetic food-line allowlist, unit and correction boundaries. | Existing receipt DTO exposes financial account fields; no food-only cursor/tombstones. No live import or ledger writes. |
| MON-003 | Conservative matching and compensation calculations. | Local purchase confirmation belongs to M4; concurrent confirm/import and balance convergence cannot be verified yet. |
| MON-004 | Unknown/disabled price boundary and pure offer/price validation. | No read-only service scope or coverage endpoint; offer list has no pagination. |
| MON-005 | Pinned source audit and synthetic contract fixtures. | Generated OpenAPI and a supported live instance remain unverified. |

See [the pinned contract audit](M3_MONET_AUDIT.md). DALI's standalone catalogue, inventory and recipes remain the baseline. An upstream MONET contract proposal exists separately; it is documentation only, not a released service API. M4 remains gated on a later M3 maintainer decision.

## Verification performed

On Node 26, both DALI branches passed lint and production builds. E3.1 passed 27 API and four web unit tests; E3.2 passed 31 API and four web unit tests. Dependency audit found zero high-severity vulnerabilities. Seven PostgreSQL/Redis integration suites passed, including the M1-through-M2 migration fixture; a targeted security integration test passed for admin versus adult/child MONET access. The Compose deployment passed all 17 Chromium checks, including bilingual keyboard access to the disabled status and child invisibility. The new MONET code makes no outbound request and adds no schema migration, so the M2 database records remain governed by the verified baseline.
