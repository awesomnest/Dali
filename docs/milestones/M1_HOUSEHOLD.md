# M1 — Household management

**Status:** E1.1 merged. E1.2 in review. **Priority:** Core (v1). **Goal:** Capture configurable household and user settings without hardcoding the originating family's routines.

**Milestone dependency:** [M0 approval](M0_REVIEW.md). Earlier requirements remain applicable.

## E1.1 — Users and household profiles

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). Both requirements below are Core.

| Access | E1.1 permissions |
|---|---|
| ADMIN | Read and rename the household, create and edit accounts, manage profiles and account links, and manage attendance. |
| ADULT | Read the household, manage profiles and attendance. Account links are private to administrators. |
| CHILD | Sign in and manage personal locale through M0 authentication. Household management endpoints deny access. |

Member profiles have a stable identity independently of an account. Meal attendance uses a local calendar date and a meal key. An override replaces the default membership for that date and meal and can include temporary guests. The API returns headcount and a two-decimal recipe portion equivalent as separate values. The profile IDs are available for the later [feedback epic](M4_MANUAL_PLANNING.md#fdb-001--mandatory-quick-optional-detailed-feedback).

### USR-001 — Single household, multiple identities

**Requirement / rationale:** One household per installation; independent login accounts and optional member profiles. ADMIN configures system, ADULT manages food/plans, restricted CHILD views permitted menus/recipes/tasks; non-login profiles and temporary guests supported.

**Acceptance criteria / edge cases:** Role permission tests; a child profile without login participates in portions and ratings; guests do not require accounts.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### HH-001 — Member and attendance settings

**Requirement / rationale:** Configure age groups, default recipe-portion equivalents, meal participation, individual dietary constraints and preferences; actual people served independent of portions cooked.

**Acceptance criteria / edge cases:** Two adults plus three children can default to four recipe portions; variable attendance changes requirements without modifying recipes.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E1.2 — Onboarding and preferences

Dependencies: [Merged E1.1](https://github.com/awesomnest/Dali/pull/6). All requirements below are Core. See the [M1 maintainer review](M1_REVIEW.md) for acceptance evidence and outstanding dependencies.

Administrators and adults can edit shared household preferences and their own personal preferences. The server combines household and personal rules in the effective settings response and flags opposing mandatory rules by target. It lists personal cuisine and objective selections first and adds household selections without repeating matching entries. Only the authenticated account's personal settings are included. Child accounts retain their E1.1 permissions.

Quick setup covers basic preferences, purchasing, and kitchen settings. Comprehensive setup adds routines, recurring purchases and dishes, and garden notes. The two paths save separate household progress. Each step can be saved or skipped, and completion means every step in that path has been addressed. Both paths edit the same database settings using revision checks that prevent stale edits from overwriting newer ones. The settings editor remains available after either path is complete. Household identity, member profiles, and attendance are available from the E1.1 screens.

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
