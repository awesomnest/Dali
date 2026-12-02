# M1 maintainer review

**Maintainer decision:** M1 approved on 2 December 2026 in the coordinator conversation. The acceptance evidence and remaining coverage are recorded below. E1.1 merged in PR #6 after its CI passed. E1.2 starts from `05547ed6b5ca0ea78b0b55ea4b6b30aa076a952b`. [E1.1 pull request](https://github.com/awesomnest/Dali/pull/6) · [E1.1 CI](https://github.com/awesomnest/Dali/actions/runs/46914877915)

| Requirement | Acceptance evidence | Remaining coverage |
|---|---|---|
| USR-001 | E1.1 account and role checks, linked and non-login profiles, and guests without accounts. | The maintainer confirmed non-login members cannot submit ratings for now. Member feedback remains scheduled for FDB-001. |
| HH-001 | The synthetic two-adult, three-child household produces five attendees and four recipe portions. Overrides affect the selected meal and preserve other defaults. | Verify the handoff to plans and recipe execution in M4. |
| HH-002 | Quick and comprehensive setup use persisted, independently resumable paths. The shared editor remains available after either path finishes. | Activate operational garden and planning features in their scheduled milestones. |
| HH-003 | Shared and personal settings have separate revisions. The effective view flags conflicting mandatory rules and retains preferences. | Verify that planning consumes effective settings and respects conflicts in M4. Verify AI requests cannot mutate settings when M7 introduces planning integrations. |
| HH-004 | Purchasing settings cover custom stores, alternate shopping days, budget, bulk exceptions, replenishment and product preferences. Domain checks use current synthetic inputs without price history. | Connect these inputs to generated shopping lists in SHP-001. |
| HH-005 | Qualitative storage fields are editable. A domain check requires adult approval for a bulk or freezing candidate that uses a full target freezer. | Verify that planning and shopping call this guard when they produce recommendations in M4. |

See [requirement traceability](../TRACEABILITY.md) for the automated evidence supporting the maintainer's decision.

## E1.2 verification

- On Node 26.14.0, lint, production build, 15 unit tests, four PostgreSQL and Redis integration suites, and the PR evidence check passed. The integration suites ran with zero skips. The dependency audit found zero vulnerabilities.
- The E1.1 migration test preserved existing profiles and account links. Prisma reported no schema difference after the upgrade. Generated OpenAPI documents revisioned settings and onboarding, including the purchasing schema and effective rule conflicts.
- All five Chromium tests passed on Compose and on the TrueNAS-format stack before and after container recreation. Quick setup saved and skipped steps while the browser could reach only DALI and the Compose API had internet egress denied. The browser also verified comprehensive resume, keyboard operation, both locales, and edits after setup.
