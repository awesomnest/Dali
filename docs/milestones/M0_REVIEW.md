# M0 maintainer review — pending

Review scope: E0.1 workspace/deployment, E0.2 security/localisation, and E0.3 engineering gates. This is a review preparation, not milestone approval. [Traceability](../TRACEABILITY.md) records evidence and open criteria for all seven M0 requirements.

- [ ] OPS-001/OPS-002: verify Prisma migrations, image build, fresh deployment, upgrades and offline startup on a clean environment. Review the four high npm advisories recorded during E0.1 and the current audit output.
- [ ] SEC-001/SEC-002: review auth, roles, audit, encryption key operations and security tests; verify any actual outbound integration enforces consent at emission, destination and redirect controls. No integration transport is shipped yet.
- [ ] I18N-001/UI-001: complete timezone, notification and route coverage and broader keyboard, contrast, responsive and MONET design review.
- [ ] OPS-003: inspect CI results, migration review, evidence gate and dependency/security checks; confirm skipped tests are not interpreted as passing integration.
- [ ] Maintainer approves M0 only after outstanding criteria are resolved; do not start M1 until the milestone gate is approved.
