# M7 — Intelligence and AI

**Status:** Planned. **Priority:** Core (v1). **Goal:** Introduce AI only after all planning inputs and local business logic exist.

**Milestone dependency:** M6 completion gate. Earlier requirements remain applicable.

## E7.1 — Provider and privacy

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### AI-001 — Independent optional AI configuration

**Requirement / rationale:** Follow MONET provider pattern: OpenAI, Azure OpenAI, Gemini and local OpenAI-compatible endpoints; independent encrypted keys, env fallback, model lists/fallback, request caps and connection tests. Disabled by default; no AI required for core.

**Acceptance criteria / edge cases:** Provider failure falls back within limits; disabled AI makes zero requests; keys masked and independent of MONET.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### AI-002 — Generated context

**Requirement / rationale:** Generate relevant Markdown from structured settings and data snapshot: anonymous household/attendance, restrictions, time/equipment, inventory confidence, prepared food, ratings high/low with reasons, history, recurring meals, events, seasonal harvest, weather, budget, offers and preferences. Context is not stored as editable authority.

**Acceptance criteria / edge cases:** Preview exact sanitized payload; allowlisted fields only, imported content treated as data; no personal IDs, raw receipts/calendars, home address, secrets or unrelated finance.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### SEC-003 — AI egress controls

**Requirement / rationale:** Enforce local sanitization, explicit revocable sharing consent for permitted extras, audit metadata/retention, redact logs, separate untrusted recipe/web text from instructions, schema validate output; no direct AI access to calendars, database or credentials.

**Acceptance criteria / edge cases:** Adversarial notes/recipes cannot disclose secret or issue writes; privacy tests cover local and cloud providers; user can inspect payload.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E7.2 — Statistical inventory

Dependencies: E7.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### INV-007 — Hybrid residual consumption

**Requirement / rationale:** Estimate staple use from purchase quantities, historical frequency, household attendance/portion groups, season and confirmed usage; residual only for unlogged or uncovered people, not logged recipes or absent/eating-out members. Use uncertain estimates and reversible ledger entries; no price history needed.

**Acceptance criteria / edge cases:** Mixed breakfast deducts actual recipe for served group plus residual for others; late confirmation reverses/replaces estimate; duplicate runs safe; reconciliation improves calibration.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### INV-008 — Statistical reconciliation and uncertainty

**Requirement / rationale:** Learn rates from inventory corrections and confirmed purchases; cold start explicit defaults/unknown, bounded estimates and confidence; exception checks remain short, explainable and skippable.

**Acceptance criteria / edge cases:** Test sparse history, stockouts, guests, bulk buys, manual corrections and disconnected MONET; no false precision or negative physical balance hidden.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E7.3 — Planning pipeline

Dependencies: E7.2; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### AI-003 — Multi-stage planning

**Requirement / rationale:** Scheduled household-relative run: local context -> AI menu/dependencies -> local existing recipe resolution/AI new drafts -> deterministic validation -> bounded AI repairs -> local shopping/prep calculation -> adult review. Stage checkpoints, retries, idempotency, cancellation and individual meal regeneration.

**Acceptance criteria / edge cases:** AI malformed/invalid output rejected; failed stage resumes without losing successful stages; no activation without adult approval; manual fallback.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### AI-004 — Variety and nutrition

**Requirement / rationale:** Automatic adaptation within rules; configurable familiar/new target, hard/soft repetition by recipe/category/protein/cuisine/type, ratings and cross-week history; dynamic qualitative AI weekly nutritional assessment (no permanent scores/calorie/macros). Popular convenience food does not dominate; safety/restrictions mandatory.

**Acceptance criteria / edge cases:** High-rated instant ramen not repeated excessively; recurring meal honored unless hard conflict; new suggestions and seasonal variety present; unknown rating neutral.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### AI-005 — Inventory-first and practical optimization

**Requirement / rationale:** Use existing inventory and stored batches, share preparations, respect time/equipment/attendance/storage, seasonal/weather/event inputs, bulk offers separately; flexible pools based on expected usage; avoid major menu changes solely for discounts.

**Acceptance criteria / edge cases:** Test linked roast, constrained freezer, weather shifts, guests and event reservations; local validation checks mandatory rules and identifies unresolved conflicts.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### AI-006 — Discovery and preferences

**Requirement / rationale:** On-demand AI suggestions when local search insufficient, recipe import/extraction/adaptation, stored detailed/concise translations; propose preference changes based on feedback but adult approval required; AI never directly changes settings or inventory.

**Acceptance criteria / edge cases:** Switch providers without losing personalization; rejected recipe not repeatedly suggested; preference proposal requires approval; no calorie tracking.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.
