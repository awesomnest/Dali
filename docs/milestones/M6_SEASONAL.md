# M6 — Seasonal and special occasions

**Status:** Planned. **Priority:** Core (v1). **Goal:** Make seasonal events and household food production first-class inputs.

**Milestone dependency:** M5 completion gate. Earlier requirements remain applicable.

## E6.1 — Traditions and events

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### EVT-001 — Special event templates

**Requirement / rationale:** Predefined optional regional events and custom household traditions, fixed/movable/custom recurrence, multi-day, required/preferred dishes, guests, separate budget, overrides and configurable lead time.

**Acceptance criteria / edge cases:** Christmas, movable Easter and custom birthday independently configured; no assumed cultural menu.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### EVT-002 — Event execution

**Requirement / rationale:** Relative prep schedule, advance shopping, reservations, overlapping storage constraints, post-event leftovers, prior-year menus and feedback; variable attendance reconfirmed.

**Acceptance criteria / edge cases:** An event weeks ahead reserves flour; ordinary plans do not consume reserved amounts; overlap conflict shown.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E6.2 — Homegrown produce

Dependencies: E6.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### GRW-001 — Permanent sources and annual planting

**Requirement / rationale:** Register fruit/nut trees, established berries/perennial plants, variety/count/productive status; annually prompt for seasonal plants/count and reuse prior-year config; outdoor/greenhouse optional.

**Acceptance criteria / edge cases:** Non-producing tree not forecast as supply; annual planting editable; no watering/fertilising/garden layout features.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### GRW-002 — Harvest forecasts

**Requirement / rationale:** Estimate ranges for yield and harvest windows using species, count, region, optional variety and history; show uncertainty; expected vs approaching vs confirmed vs preserved distinct.

**Acceptance criteria / edge cases:** Forecast does not increase inventory; reminders only during relevant windows; actual harvest informs future estimate.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### GRW-003 — Low-effort harvest and preservation

**Requirement / rationale:** Integrate availability prompts into weekly reconciliation, approximate ingredient-specific quantities or exact input, spontaneous registration, preservation projects and actual yields, surplus suggestions.

**Acceptance criteria / edge cases:** Approximate handfuls/pieces marked uncertain; confirmed tomatoes converted to jars with ledger; no requirement to weigh every harvest.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.
