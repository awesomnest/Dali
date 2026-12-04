# M4 maintainer review

Status: review pending. Maintainer approval is required before M5; no approval is recorded here.

| Requirement | Evidence and review note |
| --- | --- |
| PLN-001 | Revisioned plans, custom meal types, modes and flexible choices are covered by plan integration and EN/SK browser checks. |
| PLN-002 | Recurrence, dated exceptions, attendance and conflicts are covered by recurrence and plan tests. |
| PLN-003 | Two-adult edits, single-adult approval, stale-write rejection, preparation revalidation and retained shopping edits are covered by integration and the real-stack scenario. Notification delivery remains in its scheduled milestone. |
| PLN-004 | Preparation graph and execution checks cover reusable batches, shortages, cancellation and reservations. |
| INV-004 | Execution integration covers 4→6→5 portions, retries, ingredient substitutions, leftovers and compensating corrections. |
| INV-005 | Execution integration records three of five eligible people served with two recipe portions; unconfirmed members remain identifiable for M7 residual estimation. |
| SHP-001 | Shopping integration and the real-stack scenario cover generated needs, linked components, replan and preserved manual overrides. |
| SHP-002 | Shopping integration covers actual quantities, retry safety and both synthetic MONET reconciliation orders; the real-stack scenario confirms a purchase. |
| INV-006 | Stock-check integration and the real-stack scenario cover relevant exceptions, exact corrections, concurrency and audit. |
| RCP-005 | Local discovery tests cover stock, aliases, equipment, storage, cuisine, meal types and explicit ratings. Missing metadata stays unknown. |
| FDB-001 | Feedback integration and the real-stack scenario cover independent adult quick feedback, absent observations and reheating. Non-login members cannot submit ratings; adults can record observations. |
| FDB-002 | History tests cover recipe versions, distinct dimensions, corrected history, explicit signals and local-week provenance. Legacy executions without captured local dates remain unknown for local-date filters. |

The synthetic real-stack browser scenario used two adults and three child profiles, a four-portion household, recurrence, collaboration, a stock check, replan, purchase, linked batch reuse, independent feedback, reheating, and inventory and audit checks. Both browser contexts blocked nonlocal requests and MONET was disconnected. Host API egress was not isolated in that run.

Residual estimation is scheduled for M7; partial and unconfirmed participation remain identifiable. Notification delivery and AI planning remain in their scheduled milestones. No live MONET instance was required: reconciliation used synthetic fixtures and the local ledger. Final test outcomes and any deployment limitation are recorded in the handoff and traceability.

The E4.1 deployment smoke passed, including an API egress-denial check. The final M4 `test:deployment` attempt was stopped during the image build when free disk space fell below 1.2 GB; it did not reach deployment or egress verification. Run that check with sufficient build space before treating final M4 deployment and host-level offline operation as verified.

Final combined checks: lint and build passed; unit tests passed (66 API and 4 web); the fresh PostgreSQL/Redis integration suite passed 23 tests with no reported skips; 16 mocked preparation, shopping and feedback browser tests passed. The full real-stack scenario passed separately. The security audit reported zero vulnerabilities, and PR evidence and version checks passed. The final deployment build and host API egress check remain open as described above.
