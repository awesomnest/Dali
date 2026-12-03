# M3 — MONET integration

**Status:** In progress; live verification and acceptance remain open. **Priority:** Core (v1). **Goal:** Optional API integration after DALI owns its catalogue and inventory.

**Milestone dependency:** M2 completion gate. Earlier requirements remain applicable.

## E3.1 — Connection and synchronization

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### MON-001 — Optional connector

**Requirement / rationale:** Independent configuration, credentials, explicit scoped service auth, TLS/approved local endpoint policy, test connection, health, disconnect/reconnect, manual and scheduled sync, timeouts/backoff. API only; no MONET DB access or shared identity requirement.

**Acceptance criteria / edge cases:** DALI works disconnected; revoked/failed connection reports status; no secret leakage; no financial account permissions requested.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### MON-002 — Catalogue and purchase import

**Requirement / rationale:** Import permitted product/variant/category/mapping and food receipt line metadata; map to DALI generic ingredients; nonfood ignored; external stable IDs, units, corrections, deletions and cursor/watermark handling; unresolved lines review queue.

**Acceptance criteria / edge cases:** Replaying/overlap sync does not double-add; corrected receipt creates compensating event; unmapped/ambiguous units not silently guessed.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### MON-003 — Purchase reconciliation

**Requirement / rationale:** Reconcile shopping confirmations with imported receipts by stable linkage or cautious match (product, quantity, date/store), review ambiguity; never count a purchase twice; retain local inventory on disconnect.

**Acceptance criteria / edge cases:** Confirm then import and import then confirm yield same balance; partial packages, corrections and unrelated same-day purchases tested.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E3.2 — Price/offer data boundary

Dependencies: E3.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### MON-004 — Read price intelligence data

**Requirement / rationale:** Retrieve permitted unit-normalised historical prices, current promotions and coverage metadata on demand; MONET owns history; DALI does not independently maintain a historical price database or scan receipts.

**Acceptance criteria / edge cases:** Missing history results in unknown value; unit/package and loyalty differences preserved; disconnect disables historical assessment; no unrelated financial data stored.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### MON-005 — Contract verification

**Requirement / rationale:** Audit actual MONET OpenAPI/endpoints and auth before implementation; versioned adapter, mock and contract tests; upstream MONET changes separate PR if required. Do not invent supported endpoints.

**Acceptance criteria / edge cases:** Document pinned compatibility and scopes; integration tests against fixture or supported MONET instance; unavailable capabilities clearly disabled.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.

The [M3 review](M3_REVIEW.md) and [pinned MONET contract audit](M3_MONET_AUDIT.md) record the disabled capabilities and upstream requirements.
