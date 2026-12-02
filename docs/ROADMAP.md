# Roadmap

Implementation is dependency-driven. No AI before catalogue, inventory, optional MONET integration, manual planning, calendar/weather/promotions and seasonal data are available. Each milestone yields a testable increment; release readiness gates v1. Earlier milestone scaffolding may define settings/contracts for later features, but no unfinished feature is presented as complete.

| Milestone | Outcome | Epics | Depends on |
|---|---|---|---|
| [M0 — Foundation](milestones/M0_FOUNDATION.md) | Establish a secure, independently deployable single-household application and quality gates before domain features. | E0.1, E0.2, E0.3 | — |
| [M1 — Household management](milestones/M1_HOUSEHOLD.md) | Capture configurable household and user settings without hardcoding the originating family's routines. | E1.1, E1.2 | M0 |
| [M2 — Food management](milestones/M2_FOOD_MANAGEMENT.md) | Create the local ingredient, recipe and inventory foundation before importing from MONET. | E2.1, E2.2, E2.3 | M1 |
| [M3 — MONET integration](milestones/M3_MONET.md) | Optional API integration after DALI owns its catalogue and inventory. | E3.1, E3.2 | M2 |
| [M4 — Manual meal planning](milestones/M4_MANUAL_PLANNING.md) | Complete the deterministic manual plan-to-shopping-to-cooking workflow. | E4.1, E4.2, E4.3, E4.4 | M3 |
| [M5 — External data and integrations](milestones/M5_INTEGRATIONS.md) | Make relevant external data available locally before AI planning. | E5.1, E5.2, E5.3 | M4 |
| [M6 — Seasonal and special occasions](milestones/M6_SEASONAL.md) | Make seasonal events and household food production first-class inputs. | E6.1, E6.2 | M5 |
| [M7 — Intelligence and AI](milestones/M7_INTELLIGENCE.md) | Introduce AI only after all planning inputs and local business logic exist. | E7.1, E7.2, E7.3 | M6 |
| [M8 — Release readiness](milestones/M8_RELEASE.md) | Ship tested, accessible, operational v1 with bounded offline scope. | E8.1, E8.2, E8.3 | M7 |

[Stretch goals](STRETCH_GOALS.md) are not part of v1. Open a focused PR per epic; review acceptance evidence at each milestone. No dates promised.
