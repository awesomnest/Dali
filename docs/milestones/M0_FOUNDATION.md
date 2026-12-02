# M0 — Foundation

**Status:** In progress. **Priority:** Core (v1). **Goal:** Establish a secure, independently deployable single-household application and quality gates before domain features.

**Milestone dependency:** None; preserve existing license and review MONET patterns.

## E0.1 — Workspace and deployment

Dependencies: None. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### OPS-001 — Independent stack

**Requirement / rationale:** Use NestJS/TypeScript ESM, Vue 3/Vite/Pinia, Prisma/PostgreSQL, Redis/BullMQ, REST/OpenAPI, Docker Compose; align versions/conventions with MONET after compatibility review. No runtime MONET dependency.

**Acceptance criteria / edge cases:** Fresh deployment boots with health/readiness endpoints and no internet, AI or MONET; clean upgrade and migration tested.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### OPS-002 — Operational foundation

**Requirement / rationale:** Validate environment settings, bootstrap admin securely, separate migrator/runtime DB roles, non-root images, local development and production reverse-proxy deployment; document install, upgrades and recovery.

**Acceptance criteria / edge cases:** Missing secrets fail closed; runtime role cannot alter schema; image and deployment smoke tests pass.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E0.2 — Security and localisation

Dependencies: E0.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### SEC-001 — Local security

**Requirement / rationale:** Local credentials with Argon2id, secure rotating refresh sessions, server-side RBAC, TLS for real data, rate limits, CSRF defenses, append-only audit events, least privilege and encrypted integration credentials.

**Acceptance criteria / edge cases:** Unauthorized role/action matrix returns denial; replayed refresh token revoked; secret redaction, audit atomicity and secure-cookie tests pass.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### SEC-002 — Privacy by default

**Requirement / rationale:** No telemetry by default; local data ownership; outbound data allowlists and opt-in integrations; never transmit secrets, raw calendars, raw receipts or unrelated finance data to AI; local providers follow same policy.

**Acceptance criteria / edge cases:** Network-denied core tests pass; redaction fixtures and consent revocation block forbidden fields; no personal data in logs or samples.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### I18N-001 — Bilingual foundation

**Requirement / rationale:** Full EN/SK UI and notifications, user locale independent; metric units, local date/number formatting, currency configurable with EUR default for Slovak locale; source texts preserved.

**Acceptance criteria / edge cases:** Both locales render all routes without missing translation keys; timezone and number formatting tested.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### UI-001 — Shared design language

**Requirement / rationale:** Use MONET-aligned navigation, forms, dialogs, styles, light/dark/system themes, accessibility and responsive layouts. Shared source components permitted, no runtime dependency.

**Acceptance criteria / edge cases:** Keyboard navigation, contrast, screen sizes and themes verified; no lifestyle advertising aesthetic.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E0.3 — Engineering gates

Dependencies: E0.2; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### OPS-003 — Specification-driven development

**Requirement / rationale:** One epic per topic branch/PR; requirement IDs and tests, changelog, ADRs, migration review, security/dependency checks, milestone gate, no placeholders marked complete. AGPL-3.0-only.

**Acceptance criteria / edge cases:** CI rejects failing lint/tests/build, missing required traceability or changelog after setup; documentation-only change records its checks honestly.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.

## Compatibility review

MONET commit `ac3e3d0` uses Node 22, NestJS 12, Prisma 7, PostgreSQL 16, Redis 7 and Vue 3. DALI currently uses NestJS 12 and a Node 22 container. Prisma, Vue, deployment and database role integration remain to be implemented and verified.
