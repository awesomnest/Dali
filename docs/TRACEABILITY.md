# Requirements traceability

Initial state: all implementation and tests pending. Update the row with PR, test identifiers and evidence before marking verified; no invented results. Docs-only baseline is not implementation.

| Requirement | Epic | Status | Test evidence / PR |
|---|---|---|---|
| OPS-001 | [E0.1](milestones/M0_FOUNDATION.md) | In progress | [Deployment smoke](../scripts/compose-smoke.sh) passed with Node 26, PostgreSQL 18, Redis 8 and nginx 1.31. Compose started from empty volumes, applied one baseline, bootstrapped an admin, and reported no pending migrations on rerun. The non-root API and network isolation checks passed. Chromium verified sign-in, locale persistence and sign-out through nginx. The cloud proxy CA was supplied as a temporary Docker build secret. |
| OPS-002 | [E0.1](milestones/M0_FOUNDATION.md) | In progress | Node 26 [configuration](../apps/api/test/config.test.mjs) and [database integration](../apps/api/test/integration.test.mjs) passed on PostgreSQL 18 and Redis 8. Prisma 7 applied one SQL baseline to each disposable database and reported no schema difference. Browser claim and the host bootstrap share the first-account lock, with CLI password recovery for existing administrators. [Database integration](../apps/api/test/integration.test.mjs) passed for bootstrap, recovery and runtime DDL denial. A baseline-to-claim migration preserved an existing administrator ID and password hash. The [TrueNAS smoke test](../scripts/truenas-smoke.sh) created the administrator in Chromium and verified sign-in after the containers were recreated. |
| SEC-001 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 26 [security integration](../apps/api/test/security.integration.test.mjs) against PostgreSQL 18 and Redis 8 passed with the Prisma 7 baseline, covering CSRF, role checks, access expiry, refresh rotation/replay, logout and audit rollback. Earlier nginx checks verified security headers, the forwarded IP trust boundary and secure cookie attributes. Claim integration covers invalid codes, CSRF, simultaneous attempts, post-claim denial and the bootstrap audit. Distributed/shared-IP throttling remains open. |
| SEC-002 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 [synthetic privacy tests](../apps/api/test/privacy.test.mjs) cover consent defaults and revocation, credential encryption and tampering, projection and audit rollback; integration covers privacy endpoint authorization and redaction. Browser sign-in/logout passed with the API on a Docker internal network; a direct outbound connection from that network was denied. No outbound transport exists; future emission-time consent and destination controls remain unverified. |
| I18N-001 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 [message and formatting unit checks](../apps/web/test/foundation.test.ts) pass; Chromium verified Slovak selection persists after reload. Timezone coverage and complete route/notification coverage remain open. |
| UI-001 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 web build passes; [browser smoke check](../tests/e2e/session.spec.mjs) defined; Chromium through nginx verified login/logout and visible focus; 375px and 1280px layouts had no horizontal overflow and light/dark/system base text contrast exceeded 4.5:1. Broader keyboard, component contrast, responsive and MONET design review remain open. |
| OPS-003 | [E0.3](milestones/M0_FOUNDATION.md) | In progress | Node 26 clean install, lint, ten unit tests, production build and the dependency audit passed. `npm run security:audit` reported zero vulnerabilities. The [CI workflow](../.github/workflows/ci.yml) runs the evidence, integration and deployment gates with the updated tools and service images. The [dev release workflow](../.github/workflows/dev-release.yml) runs after green CI on main. [TrueNAS updater test](../scripts/truenas-updater-test.sh) covers update retries and preservation of dataset and port settings. A simulated release produced matching pinned artifacts, and the [TrueNAS direct HTTP stack](../scripts/truenas-smoke.sh) passed a Compose browser smoke check from empty host datasets through container recreation, including admin bootstrap, API docs, sign-in, locale persistence and sign-out. Dev releases publish the bundled web/API image with PostgreSQL and Redis. See [M0 review](milestones/M0_REVIEW.md). The [version policy](VERSIONING.md) and `npm run check:version -- origin/main` require aligned product versions and a PR increment. |
| USR-001 | [E1.1](milestones/M1_HOUSEHOLD.md) | In progress | [PostgreSQL and Redis integration](../apps/api/test/household.integration.test.mjs) verifies an M0 upgrade with an existing administrator and session, account provisioning and revocation, role and CSRF checks, linked and non-login profiles, temporary guests, runtime DB grants, and audit rollback. [Chromium contract checks](../tests/e2e/household.spec.mjs) exercise EN/SK screens, keyboard operation and the ADMIN, ADULT and CHILD views. Non-login profile participation in recipe ratings remains for [FDB-001](milestones/M4_MANUAL_PLANNING.md#fdb-001--mandatory-quick-optional-detailed-feedback). |
| HH-001 | [E1.1](milestones/M1_HOUSEHOLD.md) | Verified | [PostgreSQL and Redis integration](../apps/api/test/household.integration.test.mjs) verifies two adults plus three children yield five people and `4.00` recipe portions by default. Attendance overrides with absences and guests change the selected slot while other slots retain their defaults. [Chromium contract checks](../tests/e2e/household.spec.mjs) cover localized portion display, member edits and attendance changes. |
| HH-002 | [E1.2](milestones/M1_HOUSEHOLD.md) | In review | [Settings integration](../apps/api/test/settings.integration.test.mjs) covers staged E1.1 migration with profiles intact, independent setup paths, saved and skipped steps, resume, and later edits. [Deployed Chromium](../tests/e2e/session.spec.mjs) exercises quick and comprehensive setup with browser requests restricted to the local app. The [Compose smoke](../scripts/compose-smoke.sh) checks backend internet denial. |
| HH-003 | [E1.2](milestones/M1_HOUSEHOLD.md) | In progress | [Settings integration](../apps/api/test/settings.integration.test.mjs) covers persisted household and personal settings, revisions, role and CSRF enforcement, redacted atomic audit, and contradictory mandatory rules. Planning consumption and AI request behavior remain for M4 and M7. |
| HH-004 | [E1.2](milestones/M1_HOUSEHOLD.md) | In review | [Purchasing domain checks](../apps/api/test/settings-domain.test.mjs) use custom stores, alternate ISO weekdays, budget exceptions and replenishment thresholds without price history. [Settings integration](../apps/api/test/settings.integration.test.mjs) covers persisted purchasing edits. Generated shopping lists remain for SHP-001. |
| HH-005 | [E1.2](milestones/M1_HOUSEHOLD.md) | In review | [Storage domain checks](../apps/api/test/settings-domain.test.mjs) cover qualitative capacity, cooking limits, and blocking bulk or freezing candidates for a full target freezer without adult approval. Recommendation generation and invocation of the guard remain for M4. |
| CAT-001 | [E2.1](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Catalogue integration](../apps/api/test/catalogue.integration.test.mjs) exercises bilingual lookup, household edit preservation on seed replay, M1 upgrade and ingredient merge references. [Catalogue browser checks](../tests/e2e/catalogue.spec.mjs) cover keyboard access and locales. [Deployed browser checks](../tests/e2e/session.spec.mjs) verify a conversion correction persists through the real API. The initial seed contains four ingredients. |
| CAT-002 | [E2.1](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Catalogue integration](../apps/api/test/catalogue.integration.test.mjs) covers products, package variants, pending and confirmed mappings, and synthetic purchase/import review. Household brand preferences remain in M1 settings. [Deployed browser checks](../tests/e2e/session.spec.mjs) create and confirm a product mapping and verify persistence after reload. |
| CAT-003 | [E2.1](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Quantity domain tests](../apps/api/test/quantity.test.mjs) cover exact mass and volume conversions, estimated egg and clove weights, household corrections, density, whole-chicken yield, incompatible units, fractional portions, explicit rounding, and nonlinear scaling metadata. Recipe scaling is covered under RCP-001. |
| INV-001 | [E2.2](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Inventory integration](../apps/api/test/inventory.integration.test.mjs) exercises migration, idempotent retries, conflicting keys, concurrent deductions, reservations, transfer conservation and compensating corrections. [Deployed browser checks](../tests/e2e/session.spec.mjs) verify stock entry and persistence. |
| INV-002 | [E2.2](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Inventory integration](../apps/api/test/inventory.integration.test.mjs) covers prepared yield, fridge/freezer split, partial consumption and original preparation time. [Prepared batch tests](../apps/api/test/inventory-batch.test.mjs) cover use-window and quantity validation. [Deployed browser checks](../tests/e2e/session.spec.mjs) cover creation, reload and freezer transfer. |
| INV-003 | [E2.2](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Prepared batch tests](../apps/api/test/inventory-batch.test.mjs), [inventory integration](../apps/api/test/inventory.integration.test.mjs) and [browser checks](../tests/e2e/inventory.spec.mjs) cover confidence and unverifiable windows. [Storage guidance](architecture/FOOD_STORAGE_GUIDANCE.md) distinguishes use-by and best-before labels. Planning integration remains for M4. |
| RCP-001 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Recipe domain tests](../apps/api/test/recipe-domain.test.mjs) cover scaling without modifying the source and explicit numeric safety timing. [Recipe integration](../apps/api/test/recipes.integration.test.mjs) covers stored translations, batch provenance and an upgrade from M1 through M2 with existing household data. Free-form concise text still needs human review for safety; the detailed instructions are authoritative. |
| RCP-002 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Recipe integration](../apps/api/test/recipes.integration.test.mjs) covers adult-controlled states, independent flags, immutable edits and versioned batch references. Planning suggestions, execution-derived tested status and ratings belong to M4 and later feedback work. |
| RCP-003 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Recipe domain tests](../apps/api/test/recipe-domain.test.mjs) cover untrusted and malformed inputs, duplicate candidates, and export allowlists. Imports retain source content for human review; automatic retrieval and extraction are not implemented. AI extraction is scheduled for M7. |
| RCP-004 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | In review | [Recipe browser checks](../tests/e2e/recipes.spec.mjs) cover EN/SK views, keyboard use, scaling, role visibility and a temporary view toggle. [Recipe integration](../apps/api/test/recipes.integration.test.mjs) covers separately persisted user defaults. [Deployed browser checks](../tests/e2e/session.spec.mjs) verify recipe creation, scaling and saved versus temporary views. Offline caching is scheduled for a later milestone. |
| MON-001 | [E3.1](milestones/M3_MONET.md) | Planned | Pending |
| MON-002 | [E3.1](milestones/M3_MONET.md) | Planned | Pending |
| MON-003 | [E3.1](milestones/M3_MONET.md) | Planned | Pending |
| MON-004 | [E3.2](milestones/M3_MONET.md) | Planned | Pending |
| MON-005 | [E3.2](milestones/M3_MONET.md) | Planned | Pending |
| PLN-001 | [E4.1](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| PLN-002 | [E4.1](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| PLN-003 | [E4.1](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| PLN-004 | [E4.2](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| INV-004 | [E4.2](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| INV-005 | [E4.2](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| SHP-001 | [E4.3](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| SHP-002 | [E4.3](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| INV-006 | [E4.3](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| RCP-005 | [E4.3](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| FDB-001 | [E4.4](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| FDB-002 | [E4.4](milestones/M4_MANUAL_PLANNING.md) | Planned | Pending |
| CAL-001 | [E5.1](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| CAL-002 | [E5.1](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| CAL-003 | [E5.1](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| PLN-005 | [E5.2](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| SHP-003 | [E5.3](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| SHP-004 | [E5.3](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| SHP-005 | [E5.3](milestones/M5_INTEGRATIONS.md) | Planned | Pending |
| EVT-001 | [E6.1](milestones/M6_SEASONAL.md) | Planned | Pending |
| EVT-002 | [E6.1](milestones/M6_SEASONAL.md) | Planned | Pending |
| GRW-001 | [E6.2](milestones/M6_SEASONAL.md) | Planned | Pending |
| GRW-002 | [E6.2](milestones/M6_SEASONAL.md) | Planned | Pending |
| GRW-003 | [E6.2](milestones/M6_SEASONAL.md) | Planned | Pending |
| AI-001 | [E7.1](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| AI-002 | [E7.1](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| SEC-003 | [E7.1](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| INV-007 | [E7.2](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| INV-008 | [E7.2](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| AI-003 | [E7.3](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| AI-004 | [E7.3](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| AI-005 | [E7.3](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| AI-006 | [E7.3](milestones/M7_INTELLIGENCE.md) | Planned | Pending |
| UI-002 | [E8.1](milestones/M8_RELEASE.md) | Planned | Pending |
| NTF-001 | [E8.1](milestones/M8_RELEASE.md) | Planned | Pending |
| PWA-001 | [E8.2](milestones/M8_RELEASE.md) | Planned | Pending |
| PWA-002 | [E8.2](milestones/M8_RELEASE.md) | Planned | Pending |
| BAK-001 | [E8.3](milestones/M8_RELEASE.md) | Planned | Pending |
| BAK-002 | [E8.3](milestones/M8_RELEASE.md) | Planned | Pending |
| OPS-004 | [E8.3](milestones/M8_RELEASE.md) | Planned | Pending |
