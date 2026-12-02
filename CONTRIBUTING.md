# Contributing to DALI

DALI is specification-driven. Read [AGENTS.md](AGENTS.md), [roadmap](docs/ROADMAP.md) and [testing](docs/TESTING.md).

1. Select the next unblocked epic and requirement IDs. Inspect existing code and specs; record ambiguities and ADR proposals.
2. Create feature/<epic>, fix/<topic> or docs/<topic> branch. One epic per PR; no direct main pushes.
3. Implement acceptance tests first where practical; keep migrations safe and document new environment settings, endpoints and behavior. Validate privacy and roles at every milestone.
4. Run full local lint/unit/integration/build checks once available, plus relevant security, offline, accessibility and regression tests. Record exact commands/results; explicitly report blockers. CI must pass before merging implementation.
5. Update [traceability](docs/TRACEABILITY.md), docs and [CHANGELOG](CHANGELOG.md). PR description lists IDs, tests, migration/deployment/security impacts and deviations. Review changes and resolve issues before merge; formal milestone completion review required.

Use synthetic data only. Do not commit credentials, private receipts, calendar data or household backups. No undocumented architectural changes, unrelated refactors or stretch features. Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
