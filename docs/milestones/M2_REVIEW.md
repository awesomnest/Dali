# M2 maintainer review

**Decision: approved by the maintainer in the coordinator conversation on 2 December 2026.** The review and evidence below remain the M2 record. E2.1 and E2.2 were merged in [PR #8](https://github.com/awesomnest/Dali/pull/8) and [PR #9](https://github.com/awesomnest/Dali/pull/9); E2.3 merged in [PR #10](https://github.com/awesomnest/Dali/pull/10). M1 was approved by the maintainer; see [M1 review](M1_REVIEW.md). Requirement-specific evidence is linked in [traceability](../TRACEABILITY.md).

| Requirement | Evidence and remaining review |
|---|---|
| CAT-001 | Bilingual alias, seed override, and merge checks; seed currently contains four ingredients. Ingredient merges are restricted when inventory or recipe history references them. |
| CAT-002 | Product/variant mappings, confirmation and unmatched review checks; purchasing brand preferences remain separate from generic recipes. |
| CAT-003 | Fixed-precision mass, volume, piece, density and yield tests; fractional and nonlinear recipe scaling tests. |
| INV-001 | PostgreSQL integration exercises concurrent writes, retries, corrections, transfer conservation and audit rollback. |
| INV-002 | Prepared-batch tests cover split storage, partial use and preserved preparation time; recipe provenance is linked to immutable recipe versions. |
| INV-003 | Confidence and storage guidance are covered by domain and UI checks. Planner consumption of unknown confidence remains scheduled for M4. |
| RCP-001 | Immutable recipe versions retain ingredient data and translations; scaling preserves the original. Concise text checks recognise numeric times and temperatures, but cannot prove free-form safety instructions were preserved: human review is still required and detailed instructions are authoritative. |
| RCP-002 | Adult lifecycle control and version history are implemented. Plan acceptance, repeated suggestions, execution-derived tested status and versioned ratings depend on M4 and later feedback work. |
| RCP-003 | Human review retains URL, image and document sources without executing them; exports use allowlists. URL retrieval and automatic extraction are not implemented; AI extraction is scheduled for M7. |
| RCP-004 | Personal default and temporary view selection are covered by integration and browser checks; offline cache remains scheduled for a later milestone. |

## Migration and operations

Apply migrations in order with the deployment's migration command before starting the updated API; follow the existing backup and recovery instructions in [deployment documentation](../../deploy/README.md). The E2.3 migration adds recipe versions, reference links and personal display settings without replacing existing household, catalogue or inventory data. Prepared batches may reference a specific recipe version; existing batches retain their prior provenance. Database runtime grants and constraints are part of the migration. See traceability for upgrade-test evidence.

## Verification

On Node 26, lint, build, 23 API and four web unit tests, seven PostgreSQL/Redis integration suites, and the dependency audit passed. The staged migration fixture retained an existing M1 member through all M2 migrations. Compose deployment passed all 15 Chromium tests, including a real recipe create, scale, preference and reload flow. The TrueNAS-format stack passed all 15 Chromium tests both before and after container recreation; the isolated smoke fixture clears synthetic login rate-limit counters between runs. The initial deployment run failed because it used stale images and missing general request-body parser wiring; the corrected build passed. Review these results and the remaining criteria above along with PR checks before approving this gate. The maintainer approved M2 in the coordinator conversation; M3 may proceed subject to its own contract gate.
