# Manual planning contracts

A household plan has an editable period and shopping schedule and an immutable sequence of revisions. An adult approves a specific revision; later edits preserve that approval and set `needsRevalidation`. Optimistic revision checks reject stale edits and approvals. Downstream preparation and shopping must compare their source plan revision before use and revalidate without discarding manual edits; those integrations are delivered in E4.2 and E4.3. Notification delivery remains in its scheduled milestone.

Shopping weekdays use ISO numbering (Monday 1 through Sunday 7). Recurrence weekdays use JavaScript numbering (Sunday 0 through Saturday 6). Rules retain defaults when a dated exception is saved. Flexible choices are not treated as cooked unless explicitly marked used. Attendance totals are calculated from current household profiles and explicitly selected guests; historical snapshots of a profile's portion equivalent are not implied by these derived totals.

Plans, comments, histories and mutations require an adult household session. Mutations use the existing CSRF and atomic audit patterns. This capability remains usable with MONET disconnected and does not require internet access.

The `20261204100000_plans` migration adds planning tables without rewriting household settings, profiles, recipes or inventory. Apply the normal migrator deployment and runtime grants when upgrading from M3; plan creation snapshots the current household shopping weekdays when no explicit schedule is supplied.

## Preparation and execution

A preparation graph describes reusable recipe or independent preparation nodes and directed component-quantity edges. Quantities are decimal strings in portions. The graph must be acyclic; actual yield, availability, cancellation, storage and defrost timing can produce actionable conflicts. A graph tied to an approved plan carries its source revision and requires revalidation when that revision changes. Removing or cancelling a reservation must release it through the inventory ledger.

An execution records the recipe version, reference, planned, actual and stored portions independently of the members eligible or served. Raw ingredient deductions and prepared-batch consumption are distinct ledger operations in the same transaction, with an idempotency key and atomic audit. Corrections use compensating entries and cannot restore ingredients when their leftover batch has already been consumed or reserved. Participation includes absent, eating out and unconfirmed states so later estimation can identify remaining eligible members without inventing deductions.

## Shopping and local discovery

Shopping lists snapshot an approved plan revision and preserve manual lines and overrides during recalculation. Plan changes require recalculation before confirmation; actual purchase lines are posted idempotently to the local inventory ledger and can be reconciled with MONET using the existing local-event link. An explicitly linked preparation may replace whole target ingredient lines; an unknown replacement remains a visible quantity-review item. An independent preparation is not assumed to be a planned meal merely because the recipe is the same.

Stock checks are scoped to active plans, unchecked shopping items and configured staples. An exact count records an inventory correction; skipped or postponed checks can be revisited and resurface when their context changes. Discovery runs locally, treats uncertain stock and absent metadata conservatively, and applies household equipment and freezer rules. Rating-based discovery depends on the feedback epic.
