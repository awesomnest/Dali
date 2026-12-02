# M0 maintainer review — pending

Review scope: E0.1 workspace/deployment, E0.2 security/localisation, and E0.3 engineering gates. This is a review preparation, not milestone approval. [Traceability](../TRACEABILITY.md) records evidence and open criteria for all seven M0 requirements.

- [ ] OPS-001/OPS-002: review fresh deployment, the repeat run of the initial Prisma 7 baseline, and offline startup. Prisma 7.10.1 includes patched deepmerge-ts. Keep the scoped Effect override for GHSA-7589-6fvf-x4pw until Prisma updates its pin.
- [ ] SEC-001/SEC-002: review auth, roles, audit, encryption key operations and security tests; verify any actual outbound integration enforces consent at emission, destination and redirect controls. No integration transport is shipped yet.
- [ ] I18N-001/UI-001: complete timezone, notification and route coverage and broader keyboard, contrast, responsive and MONET design review.
- [ ] OPS-003: inspect CI results, migration review, evidence gate and dependency/security checks; confirm skipped tests are not interpreted as passing integration.
- [ ] Maintainer approves M0 only after outstanding criteria are resolved; do not start M1 until the milestone gate is approved.
