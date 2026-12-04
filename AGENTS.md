# DALI — instructions for coding agents

Read [README](README.md), [requirements](docs/REQUIREMENTS.md), [roadmap](docs/ROADMAP.md), [traceability](docs/TRACEABILITY.md), relevant milestone/ADR and [privacy](docs/architecture/PRIVACY.md) before changes. This is a specification-only repository until M0 is implemented. Do not claim absent scripts or functionality work.

## Mandatory rules

- Follow milestone order; one implementation epic per topic branch/PR. Never push directly to main. Do not implement stretch goals prematurely. Keep changes scoped; clarify conflicting requirements or record a proposed ADR for review.
- For every PR targeting main, bump the shared version and follow [versioning rules](docs/VERSIONING.md); obtain maintainer confirmation for a major bump when its scope is uncertain.
- Use TDD where practical; each requirement ID must map to acceptance tests and traceability evidence. Update docs, OpenAPI, migrations, tests and changelog in the same PR; no placeholders as completed features. Review every milestone before the next.
- Preserve independent operation: no mandatory MONET, calendar, internet, cloud or AI. No direct MONET DB access. No independent historical price tracking or receipt scanner.
- Enforce RBAC and privacy in server logic, not prompts or UI. Treat imports and AI outputs as untrusted. Never log or commit secrets, real household data, receipts, calendar contents, backups, personal samples or .env. Use synthetic fixtures. Credentials never enter AI context.
- Use fixed-precision Decimal/NUMERIC for money and quantities; explicit unit conversion, uncertainty and rounding. Ledger changes and audit events atomic; idempotency required for retries and sync. Preserve history through compensating entries. No silent negative stock or duplicate deductions.
- Structured settings authoritative. Generated Markdown is only AI input. AI proposes, deterministic application validates and calculates, adults approve. No silent settings modifications. Local data remains owned by DALI.
- EN/SK UI and user locale, accessibility, responsive PWA, MONET design conventions. No runtime coupling. Validate all env variables and document .env.example; use local bind/internal container networking and least privilege.
- Run lint, unit, integration/E2E, build, relevant security and offline checks before push once M0 establishes commands. Record actual outcomes or blockers; never fabricate verification. Update CHANGELOG under Unreleased. Maintain AGPL-3.0-only.

## Expected repository layout (M0 proposal)

apps/api, apps/web, packages/shared (if useful), deploy/, scripts/, docs/. Follow MONET's Node/npm and Compose conventions after checking compatibility. Add exact commands to README after scaffolding, not before.
