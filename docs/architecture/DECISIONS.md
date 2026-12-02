# Architecture decision records (initial baseline)

| ADR | Decision | Rationale / rejected alternative |
|---|---|---|
| ADR-001 | Standalone, optional MONET API | Avoid coupled deployment/DB/auth; MONET owns historical price data |
| ADR-002 | Structured settings, generated Markdown for AI only | Single source of truth; no independently edited preferences file |
| ADR-003 | Local deterministic workflow, AI last | Creative AI cannot substitute for inventory, scheduling, quantities, validation or approval |
| ADR-004 | Ledger, batch and reservation separation | Correct actual use, reusable preparations, auditable corrections and idempotent imports |
| ADR-005 | Hybrid residual estimates | Minimize manual tracking; no double counting explicit meals, late compensation |
| ADR-006 | Privacy boundary before every AI call | No direct AI calendar/finance access; explicit local rules and anonymized constraints |
| ADR-007 | One household initially; MONET-aligned stack/design/AGPL | Lower complexity; independent deployments; later multi-household |
| ADR-008 | Standalone offers, value assessment based on MONET | Avoid duplicate price history or misleading discount claims |
| ADR-009 | Staggered PWA | Offline shopping/read views first, advanced offline mutations later |
| ADR-010 | Generic recipes and preference-aware shopping | Reusable recipe versions, commercial products interchangeable if suitable |
| ADR-011 | Prepared food tracking core, raw expiry deferred | Waste reduction with minimal manual burden; safety guidance retained |
| ADR-012 | One adult approval, collaborative edits | Avoid blocking both adults; revision audit and revalidation |

Propose changes as reviewed ADRs with requirement impacts, migration implications and tests. Details not agreed (API scopes, precise estimator, storage safety reference, reminder defaults, offline conflict handling) remain open implementation decisions, not assumed facts.
