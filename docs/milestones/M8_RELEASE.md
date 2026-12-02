# M8 — Release readiness

**Status:** Planned. **Priority:** Core (v1). **Goal:** Ship tested, accessible, operational v1 with bounded offline scope.

**Milestone dependency:** M7 completion gate. Earlier requirements remain applicable.

## E8.1 — Dashboard and notifications

Dependencies: Previous milestone gate. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### UI-002 — Adaptive dashboard

**Requirement / rationale:** Action-oriented today/next meals, prep, attention, stored food, shopping, events, garden and relevant offers; auto priority plus per-user reorder/hide/collapse; no ads, sponsorship or popups; optional images.

**Acceptance criteria / edge cases:** Urgent tasks prioritized; users have different layouts; promotions can be disabled; no aggressive urgency.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### NTF-001 — In-app and Web Push

**Requirement / rationale:** Opt-in per-user categories/timing/frequency/quiet hours/privacy mode; plan changes, approval, shopping/checks, advance prep, leftovers, pending feedback, relevant offers and integration failures; safe endpoint validation and encrypted push secrets.

**Acceptance criteria / edge cases:** Lock-screen privacy redacts sensitive data; quiet hours honored across DST; duplicate reminder avoided; opt-out works.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E8.2 — Offline PWA

Dependencies: E8.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### PWA-001 — Initial offline scope

**Requirement / rationale:** Installable responsive PWA; cache approved plan/recipes and active shopping list; offline check-off and quantity edits with durable outbox, versioned/idempotent sync, basic conflict handling and clear connectivity/staleness.

**Acceptance criteria / edge cases:** Airplane-mode shopping changes survive reload and sync once; concurrent edits resolved or surfaced; cache cleared on logout; no AI offline unless reachable local provider.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### PWA-002 — Network isolation

**Requirement / rationale:** Server core operations remain functional without internet; providers fail gracefully with cached/stale labels, not blocking manual functionality.

**Acceptance criteria / edge cases:** Docker no-internet integration suite; manual plan, purchase, inventory, recipe and approval complete.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E8.3 — Backup and release gate

Dependencies: E8.2; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and planned.

### BAK-001 — Backup and recovery

**Requirement / rationale:** Follow MONET approach: authenticated encrypted automatic/manual backups, configured retention, checksums/restore verification, separate key handling, optional rclone remote encrypted backups; local-only recovery and documented migration.

**Acceptance criteria / edge cases:** Restore into clean instance restores recipes/history/settings; tampered archive rejected; no plaintext remote upload; recovery runbook tested.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### BAK-002 — Data portability

**Requirement / rationale:** Full household export/migration distinct from shareable recipe/collection/ingredient/settings templates; remove personal details, ratings, inventory, histories and credentials from shareable exports by default.

**Acceptance criteria / edge cases:** Round-trip export/import with version and conflict handling; public fixture scan shows no personal data or secrets.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### OPS-004 — Release verification

**Requirement / rationale:** Complete regression, security/accessibility, dependency/image scans, migration rollback/recovery, performance, API/operational/user docs; formal milestone review and traceability status. Stagger advanced PWA and other deferred items.

**Acceptance criteria / edge cases:** All core acceptance criteria verified or explicitly blocked; no unresolved critical vulnerabilities; release checklist signed off; changelog and versions aligned.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.
