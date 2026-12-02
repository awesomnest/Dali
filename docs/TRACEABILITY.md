# Requirements traceability

Initial state: all implementation and tests pending. Update the row with PR, test identifiers and evidence before marking verified; no invented results. Docs-only baseline is not implementation.

| Requirement | Epic | Status | Test evidence / PR |
|---|---|---|---|
| OPS-001 | [E0.1](milestones/M0_FOUNDATION.md) | In progress | [Deployment check](../scripts/compose-smoke.sh) is defined. Node 22: web production build passed; API `/health`, `/docs`, `/ready` returned 200 with PostgreSQL and Redis; `/ready` returned 503 with Redis stopped. Initial migration SQL applied directly. Prisma migration, full image startup, clean upgrade and offline startup pending: Prisma engine download returned HTTP 403; Compose image build also failed at `npm ci` with npm “Exit handler never called”. |
| OPS-002 | [E0.1](milestones/M0_FOUNDATION.md) | In progress | Node 22: [configuration](../apps/api/test/config.test.mjs) and isolated PostgreSQL [bootstrap and role tests](../apps/api/test/integration.test.mjs) passed, including concurrent bootstrap retries and runtime DDL denial; Compose rejected missing secrets, PostgreSQL/Redis started healthy and Redis ran as UID 999. Node 22 Prisma migrations and database/security integration passed with the overrides; full image smoke remains pending. Prisma configuration dependency overrides address two high advisories and `npm run security:audit` reports zero vulnerabilities. |
| SEC-001 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 security integration passed with old-session expiry, replay and authorization checks; nginx HTTP/HTTPS header checks passed, and a forged forwarded-IP header was ignored in a live proxy check. Node 22 security integration passed access expiry, refresh rotation, replay, logout and absolute family expiry; Chromium through nginx verified simultaneous two-tab renewal and cross-tab logout. Migration SQL was applied directly; Prisma migration execution remains blocked. Distributed/shared-IP throttling remains open. Node 22 [security integration](../apps/api/test/security.integration.test.mjs) against disposable PostgreSQL/Redis: CSRF, role denials, refresh replay revocation, audit rollback and runtime audit mutation denial passed; Chromium through nginx verified Secure, HttpOnly, SameSite=Strict cookies and login/logout. Full build and Prisma migration remain blocked by inherited E0.1 issues. |
| SEC-002 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 [synthetic privacy tests](../apps/api/test/privacy.test.mjs) cover consent defaults and revocation, credential encryption and tampering, projection and audit rollback; integration covers privacy endpoint authorization and redaction. Browser sign-in/logout passed with the API on a Docker internal network; a direct outbound connection from that network was denied. No outbound transport exists; future emission-time consent and destination controls remain unverified. |
| I18N-001 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 [message and formatting unit checks](../apps/web/test/foundation.test.ts) pass; Chromium verified Slovak selection persists after reload. Timezone coverage and complete route/notification coverage remain open. |
| UI-001 | [E0.2](milestones/M0_FOUNDATION.md) | In progress | Node 22 web build passes; [browser smoke check](../tests/e2e/session.spec.mjs) defined; Chromium through nginx verified login/logout and visible focus; 375px and 1280px layouts had no horizontal overflow and light/dark/system base text contrast exceeded 4.5:1. Broader keyboard, component contrast, responsive and MONET design review remain open. |
| OPS-003 | [E0.3](milestones/M0_FOUNDATION.md) | In progress | [CI workflow](../.github/workflows/ci.yml): `npm run lint`, `npm run check:evidence`, `npm run test:integration`, `npm run security:audit`, and `npm run test:deployment` define CI gates. Node 22: lint, ten unit tests, full build including Prisma generation, and security audit passed with scoped dependency overrides. Earlier clean checkout evidence gate passed and rejected a synthetic implementation diff missing evidence. Deployment image build previously failed at npm ci. Node 22 migration-driven integration passed against disposable PostgreSQL and Redis; remote CI and deployment E2E remain unverified. See [M0 review](milestones/M0_REVIEW.md). |
| USR-001 | [E1.1](milestones/M1_HOUSEHOLD.md) | Planned | Pending |
| HH-001 | [E1.1](milestones/M1_HOUSEHOLD.md) | Planned | Pending |
| HH-002 | [E1.2](milestones/M1_HOUSEHOLD.md) | Planned | Pending |
| HH-003 | [E1.2](milestones/M1_HOUSEHOLD.md) | Planned | Pending |
| HH-004 | [E1.2](milestones/M1_HOUSEHOLD.md) | Planned | Pending |
| HH-005 | [E1.2](milestones/M1_HOUSEHOLD.md) | Planned | Pending |
| CAT-001 | [E2.1](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| CAT-002 | [E2.1](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| CAT-003 | [E2.1](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| INV-001 | [E2.2](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| INV-002 | [E2.2](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| INV-003 | [E2.2](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| RCP-001 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| RCP-002 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| RCP-003 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
| RCP-004 | [E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Planned | Pending |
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
