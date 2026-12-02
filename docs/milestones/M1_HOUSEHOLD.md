# M1 — Household management

**Status:** Planned. **Priority:** Core (v1). **Goal:** Capture configurable household and user settings without hardcoding the originating family's routines.

**Milestone dependency:** M0 completion gate. Earlier requirements remain applicable.

## E1.1 — Users and household profiles

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### USR-001 — Single household, multiple identities

**Requirement / rationale:** One household per installation; independent login accounts and optional member profiles. ADMIN configures system, ADULT manages food/plans, restricted CHILD views permitted menus/recipes/tasks; non-login profiles and temporary guests supported.

**Acceptance criteria / edge cases:** Role permission tests; a child profile without login participates in portions and ratings; guests do not require accounts.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### HH-001 — Member and attendance settings

**Requirement / rationale:** Configure age groups, default recipe-portion equivalents, meal participation, individual dietary constraints and preferences; actual people served independent of portions cooked.

**Acceptance criteria / edge cases:** Two adults plus three children can default to four recipe portions; variable attendance changes requirements without modifying recipes.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E1.2 — Onboarding and preferences

Dependencies: E1.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### HH-002 — Dual onboarding

**Requirement / rationale:** Quick and comprehensive paths with skip/resume; editable settings; no mandatory external integration/AI. Capture household, routines, cuisine, dietary requirements, skills, time, equipment, storage, stores, staples, recurring purchases/dishes, garden and planning objectives; later milestone fields activate as implemented.

**Acceptance criteria / edge cases:** Quick setup completes offline; comprehensive progress resumes; all collected fields editable; no real household data seeded.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### HH-003 — Structured settings

**Requirement / rationale:** DB is sole authority for structured constraints and qualitative text; distinguish mandatory vs preferred rules, household vs per-user defaults; no independently edited preferences Markdown.

**Acceptance criteria / edge cases:** Edits persist and affect planning; no AI request mutates settings; conflicting mandatory rules flagged.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### HH-004 — Purchasing preferences

**Requirement / rationale:** Configure followed/primary/secondary/opportunistic retailers, location/region, online shops, loyalty, regular shopping day(s), budget and bulk exceptions, staple replenishment, preferred products/brands and required quality/exclusions.

**Acceptance criteria / edge cases:** Settings allow alternate shopping days and custom stores; preferences can be modified and used without price history.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### HH-005 — Equipment and storage

**Requirement / rationale:** Configure kitchen equipment, cooking skills, active/total time constraints and custom storage locations with type, qualitative capacity/fullness, temperature/seasonal description, limitations and preferred categories.

**Acceptance criteria / edge cases:** Capacity/fullness can be edited without precise dimensions; freezer full prevents unapproved bulk/freezing recommendations.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.
