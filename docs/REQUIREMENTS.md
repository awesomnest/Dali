# Requirements index

Baseline derived from the product discovery and subsequent corrections. Requirements are normative in the milestone files; this index is the canonical lookup, not a second copy of their text. All entries are planned, not implemented. IDs remain stable; amend through reviewed PR/ADR. Priority Core = v1; deferred work lives in STRETCH_GOALS.md. Dependencies are milestone order plus explicit epic gates; individual requirement dependencies inherit their epic gates and domain invariants.

| ID | Requirement | Milestone / epic | Priority |
|---|---|---|---|
| OPS-001 | Independent stack | [M0 / E0.1](milestones/M0_FOUNDATION.md) | Core |
| OPS-002 | Operational foundation | [M0 / E0.1](milestones/M0_FOUNDATION.md) | Core |
| SEC-001 | Local security | [M0 / E0.2](milestones/M0_FOUNDATION.md) | Core |
| SEC-002 | Privacy by default | [M0 / E0.2](milestones/M0_FOUNDATION.md) | Core |
| I18N-001 | Bilingual foundation | [M0 / E0.2](milestones/M0_FOUNDATION.md) | Core |
| UI-001 | Shared design language | [M0 / E0.2](milestones/M0_FOUNDATION.md) | Core |
| OPS-003 | Specification-driven development | [M0 / E0.3](milestones/M0_FOUNDATION.md) | Core |
| USR-001 | Single household, multiple identities | [M1 / E1.1](milestones/M1_HOUSEHOLD.md) | Core |
| HH-001 | Member and attendance settings | [M1 / E1.1](milestones/M1_HOUSEHOLD.md) | Core |
| HH-002 | Dual onboarding | [M1 / E1.2](milestones/M1_HOUSEHOLD.md) | Core |
| HH-003 | Structured settings | [M1 / E1.2](milestones/M1_HOUSEHOLD.md) | Core |
| HH-004 | Purchasing preferences | [M1 / E1.2](milestones/M1_HOUSEHOLD.md) | Core |
| HH-005 | Equipment and storage | [M1 / E1.2](milestones/M1_HOUSEHOLD.md) | Core |
| CAT-001 | Bilingual generic catalogue | [M2 / E2.1](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| CAT-002 | Commercial product mapping | [M2 / E2.1](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| CAT-003 | Quantities and yields | [M2 / E2.1](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| INV-001 | Event ledger and adjustments | [M2 / E2.2](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| INV-002 | Prepared food | [M2 / E2.2](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| INV-003 | Confidence and indicative shelf life | [M2 / E2.2](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| RCP-001 | Structured recipes | [M2 / E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| RCP-002 | Lifecycle and versioning | [M2 / E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| RCP-003 | Imports and exports | [M2 / E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| RCP-004 | Personal recipe view | [M2 / E2.3](milestones/M2_FOOD_MANAGEMENT.md) | Core |
| MON-001 | Optional connector | [M3 / E3.1](milestones/M3_MONET.md) | Core |
| MON-002 | Catalogue and purchase import | [M3 / E3.1](milestones/M3_MONET.md) | Core |
| MON-003 | Purchase reconciliation | [M3 / E3.1](milestones/M3_MONET.md) | Core |
| MON-004 | Read price intelligence data | [M3 / E3.2](milestones/M3_MONET.md) | Core |
| MON-005 | Contract verification | [M3 / E3.2](milestones/M3_MONET.md) | Core |
| PLN-001 | Custom meal types and modes | [M4 / E4.1](milestones/M4_MANUAL_PLANNING.md) | Core |
| PLN-002 | Recurring rules and attendance | [M4 / E4.1](milestones/M4_MANUAL_PLANNING.md) | Core |
| PLN-003 | Shared review and revisions | [M4 / E4.1](milestones/M4_MANUAL_PLANNING.md) | Core |
| PLN-004 | Linked preparations | [M4 / E4.2](milestones/M4_MANUAL_PLANNING.md) | Core |
| INV-004 | Execution and portion scaling | [M4 / E4.2](milestones/M4_MANUAL_PLANNING.md) | Core |
| INV-005 | Consumption event foundation | [M4 / E4.2](milestones/M4_MANUAL_PLANNING.md) | Core |
| SHP-001 | Editable shared shopping lists | [M4 / E4.3](milestones/M4_MANUAL_PLANNING.md) | Core |
| SHP-002 | Purchase confirmation | [M4 / E4.3](milestones/M4_MANUAL_PLANNING.md) | Core |
| INV-006 | Exception reconciliation | [M4 / E4.3](milestones/M4_MANUAL_PLANNING.md) | Core |
| RCP-005 | What can I cook? | [M4 / E4.3](milestones/M4_MANUAL_PLANNING.md) | Core |
| FDB-001 | Mandatory quick, optional detailed feedback | [M4 / E4.4](milestones/M4_MANUAL_PLANNING.md) | Core |
| FDB-002 | History and scoring data | [M4 / E4.4](milestones/M4_MANUAL_PLANNING.md) | Core |
| CAL-001 | Internal calendar | [M5 / E5.1](milestones/M5_INTEGRATIONS.md) | Core |
| CAL-002 | Optional Google Calendar | [M5 / E5.1](milestones/M5_INTEGRATIONS.md) | Core |
| CAL-003 | Local classifications | [M5 / E5.1](milestones/M5_INTEGRATIONS.md) | Core |
| PLN-005 | Weather and regional seasonality | [M5 / E5.2](milestones/M5_INTEGRATIONS.md) | Core |
| SHP-003 | Followed retailer discount discovery | [M5 / E5.3](milestones/M5_INTEGRATIONS.md) | Core |
| SHP-004 | MONET-powered value assessment | [M5 / E5.3](milestones/M5_INTEGRATIONS.md) | Core |
| SHP-005 | Budget and price limits | [M5 / E5.3](milestones/M5_INTEGRATIONS.md) | Core |
| EVT-001 | Special event templates | [M6 / E6.1](milestones/M6_SEASONAL.md) | Core |
| EVT-002 | Event execution | [M6 / E6.1](milestones/M6_SEASONAL.md) | Core |
| GRW-001 | Permanent sources and annual planting | [M6 / E6.2](milestones/M6_SEASONAL.md) | Core |
| GRW-002 | Harvest forecasts | [M6 / E6.2](milestones/M6_SEASONAL.md) | Core |
| GRW-003 | Low-effort harvest and preservation | [M6 / E6.2](milestones/M6_SEASONAL.md) | Core |
| AI-001 | Independent optional AI configuration | [M7 / E7.1](milestones/M7_INTELLIGENCE.md) | Core |
| AI-002 | Generated context | [M7 / E7.1](milestones/M7_INTELLIGENCE.md) | Core |
| SEC-003 | AI egress controls | [M7 / E7.1](milestones/M7_INTELLIGENCE.md) | Core |
| INV-007 | Hybrid residual consumption | [M7 / E7.2](milestones/M7_INTELLIGENCE.md) | Core |
| INV-008 | Statistical reconciliation and uncertainty | [M7 / E7.2](milestones/M7_INTELLIGENCE.md) | Core |
| AI-003 | Multi-stage planning | [M7 / E7.3](milestones/M7_INTELLIGENCE.md) | Core |
| AI-004 | Variety and nutrition | [M7 / E7.3](milestones/M7_INTELLIGENCE.md) | Core |
| AI-005 | Inventory-first and practical optimization | [M7 / E7.3](milestones/M7_INTELLIGENCE.md) | Core |
| AI-006 | Discovery and preferences | [M7 / E7.3](milestones/M7_INTELLIGENCE.md) | Core |
| UI-002 | Adaptive dashboard | [M8 / E8.1](milestones/M8_RELEASE.md) | Core |
| NTF-001 | In-app and Web Push | [M8 / E8.1](milestones/M8_RELEASE.md) | Core |
| PWA-001 | Initial offline scope | [M8 / E8.2](milestones/M8_RELEASE.md) | Core |
| PWA-002 | Network isolation | [M8 / E8.2](milestones/M8_RELEASE.md) | Core |
| BAK-001 | Backup and recovery | [M8 / E8.3](milestones/M8_RELEASE.md) | Core |
| BAK-002 | Data portability | [M8 / E8.3](milestones/M8_RELEASE.md) | Core |
| OPS-004 | Release verification | [M8 / E8.3](milestones/M8_RELEASE.md) | Core |
