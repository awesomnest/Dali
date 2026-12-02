# M5 — External data and integrations

**Status:** Planned. **Priority:** Core (v1). **Goal:** Make relevant external data available locally before AI planning.

**Milestone dependency:** M4 completion gate. Earlier requirements remain applicable.

## E5.1 — Calendar

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### CAL-001 — Internal calendar

**Requirement / rationale:** Food-relevant availability, guests, holidays, eating out, limited prep, shopping opportunities; manual events and classifications, configurable schedules and per-week overrides.

**Acceptance criteria / edge cases:** Manual calendar works without external service; attendance and prep constraints update deterministically.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### CAL-002 — Optional Google Calendar

**Requirement / rationale:** First external provider; read-only OAuth with minimal scopes, selectable calendars, encrypted tokens, revocation, incremental sync and local rule matching/override; no AI event interpretation or raw calendar sharing by default.

**Acceptance criteria / edge cases:** Rule matches office event to absence; override wins; revoke works; raw titles/attendees/location/links excluded from outgoing AI context.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### CAL-003 — Local classifications

**Requirement / rationale:** Explicit keyword/title/calendar/duration/recurrence rules and manual reclassification. Send only anonymous meal counts, availability windows and relevant constraints; additional non-sensitive detail only after explicit consent.

**Acceptance criteria / edge cases:** Private event fixture yields anonymous constraints; no identifiers or PI leaks; timezone/DST and recurring exceptions tested.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E5.2 — Weather and seasonal inputs

Dependencies: E5.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### PLN-005 — Weather and regional seasonality

**Requirement / rationale:** Configure household region/timezone locally; retrieve weather and seasonal produce/holiday reference data via optional providers; pass relevant conditions not address; stale/unavailable data marked.

**Acceptance criteria / edge cases:** No weather internet dependency for manual planner; outdated forecasts labelled; heat/grill and seasonal recommendations later available to AI.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E5.3 — Promotions and value

Dependencies: E5.2; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### SHP-003 — Followed retailer discount discovery

**Requirement / rationale:** Configure retailers during onboarding/settings; periodic offer retrieval via permitted sources, valid dates, region, pack/loyalty terms, source and freshness; match relevant staples/list/preferences, gentle optional UI; no ads or independent price history.

**Acceptance criteria / edge cases:** Show advertised offer and validity, hide expired; failed source marked; no unsupported claim of good value standalone.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### SHP-004 — MONET-powered value assessment

**Requirement / rationale:** DALI computes discount attractiveness using MONET history (same product/unit, recent/comparable sample, coverage), inventory, consumption, capacity and preferences; bulk recommendations separate; standalone unavailable. No drastic replan due to offers.

**Acceptance criteria / edge cases:** History absent -> unknown; comparable unit calculations exact; full freezer limits recommendation; separate bulk exception from regular budget.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### SHP-005 — Budget and price limits

**Requirement / rationale:** Household configurable normal ceiling and explicit bulk exceptions; use available current offer quotes or MONET data, label estimate coverage, avoid inventing prices or keeping independent price history.

**Acceptance criteria / edge cases:** Incomplete estimate flagged, bulk separate, no guarantee under budget when data missing; manual user override logged.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.
