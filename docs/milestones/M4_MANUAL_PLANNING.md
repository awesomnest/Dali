# M4 — Manual meal planning

**Status:** Planned. **Priority:** Core (v1). **Goal:** Complete the deterministic manual plan-to-shopping-to-cooking workflow.

**Milestone dependency:** M3 completion gate. Earlier requirements remain applicable.

## E4.1 — Plans and collaborative editing

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### PLN-001 — Custom meal types and modes

**Requirement / rationale:** Households define meal types and scheduled, flexible pool, staples-only or disabled modes. Editable period, default shopping schedule and weekly overrides; flexible options across whole week with cross-week usage history.

**Acceptance criteria / edge cases:** Custom meal type works; flexible suggestions not assumed all cooked; prior/current/next plans and actual usage distinguishable.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### PLN-002 — Recurring rules and attendance

**Requirement / rationale:** Configurable recurring staple dishes and purchases, weekly/custom recurrence, date exceptions, default portions, required/preferred, seasonal applicability, attendance, guests, eating out and hard/soft repetition constraints.

**Acceptance criteria / edge cases:** Recurring meal on any weekday; exceptions do not mutate defaults; conflicts reported rather than silently bypassed.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### PLN-003 — Shared review and revisions

**Requirement / rationale:** Both adults can edit, comment, add/remove/reorder/replace meals; one adult approval sufficient; draft/approved revisions, actor history, concurrent edits guarded; post-approval change revalidates requirements and notifications.

**Acceptance criteria / edge cases:** Two adults edit without lost updates; one approves; revision changes reservations/list without wiping manual edits.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E4.2 — Preparation and dependency graph

Dependencies: E4.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### PLN-004 — Linked preparations

**Requirement / rationale:** Plan reusable component batches and dependent meals, target/actual yields, quantities, reservations, storage/defrost timing, independent prep projects; acyclic dependencies, propagate shortage/reschedule conflicts.

**Acceptance criteria / edge cases:** Roast reused in wraps and another dish; insufficient yield prompts adjustment; cancel releases reservation; no double-counted raw ingredients.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### INV-004 — Execution and portion scaling

**Requirement / rationale:** Record reference, planned, actual prepared and stored portions separately from people served; allow fractional portions, per-ingredient overrides/substitutions, prepare unplanned meals and corrections; deduct actual ingredients atomically, create leftover batches and release reservation.

**Acceptance criteria / edge cases:** Four-portions recipe scaled to six and actual five; original unchanged; duplicate confirmation/retry safe; corrections compensate exactly.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### INV-005 — Consumption event foundation

**Requirement / rationale:** Log explicit recipe execution for all or main group; absence/eating out, no-confirmation and partial attendance distinguishable; retain time/meal/member scope for future statistical estimator; late log replaces estimated events once M7 exists.

**Acceptance criteria / edge cases:** A mixed breakfast logs three of five served with two recipe portions; remaining two eligible for residual estimate; no duplicate explicit deduction.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E4.3 — Shopping, reconciliation and discovery

Dependencies: E4.2; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### SHP-001 — Editable shared shopping lists

**Requirement / rationale:** Calculate requirements net of inventory and reservations; flexible pools based on expected usage, not sum; categories/store, staples, optional promos/bulk, manual additions/quantity/product/retailer edits retained through recalculation; synchronize checklists.

**Acceptance criteria / edge cases:** Manual overrides survive replan; linked batches not double counted; missing quantities surfaced; non-plan purchases supported.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### SHP-002 — Purchase confirmation

**Requirement / rationale:** Confirm item/list, change actual packages/quantity/product, add unexpected or remove unavailable items, support recurring purchases with configurable confirmation; inventory adjustments separate. No native receipt scanning or historical price tracking.

**Acceptance criteria / edge cases:** Confirm twice idempotent; modified purchases add actual quantities; standalone works offline from internet; MONET reconciliation path exercised.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### INV-006 — Exception reconciliation

**Requirement / rationale:** Before shopping show short checklist of uncertain/depleted/required staples; sufficient/low/empty/exact, skip/postpone, shared adult results; update estimates and confidence; no full inventory required.

**Acceptance criteria / edge cases:** Only relevant exceptions surfaced; exact correction recorded; concurrent response handled; season checks added M6.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### RCP-005 — What can I cook?

**Requirement / rationale:** Local library search by ingredients, stored preparations, time, portions, equipment, cuisine/meal, ratings, shopping tolerance and storage suitability; AI extension in M7.

**Acceptance criteria / edge cases:** Works with network and AI disabled; ranked/filtered results explain missing ingredients.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E4.4 — Feedback

Dependencies: E4.3; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### FDB-001 — Mandatory quick, optional detailed feedback

**Requirement / rationale:** Each confirmed recipe execution requires quick enjoyment 1–5 and cook again yes/modified/no, pending queue without blocking inventory; both adults may independently rate; detailed optional taste per member, observed acceptance/amount, ease/fun, cleanup, weekday/weekend, fridge/freezer/reheat quality, actual time, modifications/comments.

**Acceptance criteria / edge cases:** Pending quick feedback tracked; second adult rating independent; N/A for absent child, missing not negative; later reheating feedback linked to execution/version.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### FDB-002 — History and scoring data

**Requirement / rationale:** Retain recipe/version and execution-level history, actual dates, meal type, participation, rating dimensions, favourites and negative/rejected signals; no permanent nutrition score.

**Acceptance criteria / edge cases:** Scores can differentiate taste vs cleanup; cross-week frequency uses confirmed history; unselected suggestion not a negative rating.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.
