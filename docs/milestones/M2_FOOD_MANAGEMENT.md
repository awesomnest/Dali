# M2 — Food management

**Status:** In review. **Priority:** Core (v1). **Goal:** Create the local ingredient, recipe and inventory foundation before importing from MONET.

**Milestone dependency:** M1 completion gate. Earlier requirements remain applicable.

## E2.1 — Catalogue and conversion

Dependencies: [Approved M1](M1_REVIEW.md). This focused epic implements the Core catalogue requirements below.

Ingredient UUIDs remain resolvable after a merge. Generic ingredients and commercial products are separate, and package variants reference products and optionally a confirmed ingredient. Unmatched purchase and import candidates can be reviewed locally. Quantities use decimal strings. Exact conversions cover mass and volume; piece weights, density, and yield require explicit uncertainty. Recipe and inventory consumers are scheduled in later epics.

### CAT-001 — Bilingual generic catalogue

**Requirement / rationale:** Ship extensible EN/SK common ingredients, aliases, categories, canonical units, indicative shelf life, seasonality, storage, optional yields/conversions and substitutions. Manual edits, merges, and additions from purchases/imports; preserve overrides on seed upgrades.

**Acceptance criteria / edge cases:** SK and EN resolve same ingredient; seed upgrade preserves edits; uncertain mapping needs confirmation; merge retains references.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### CAT-002 — Commercial product mapping

**Requirement / rationale:** Separate products, variants/package sizes and generic ingredients; optional brand, quality attributes and retailer aliases. Map multiple products to one ingredient; recipes never depend on brand.

**Acceptance criteria / edge cases:** A package of any suitable pasta maps to generic pasta; buying preferences can favor a brand; unmapped purchases are reviewable.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### CAT-003 — Quantities and yields

**Requirement / rationale:** Fixed-precision quantities, units and rounding; exact dimensional conversions vs explicitly approximate piece weights, density, edible/cooking yield; allow household corrections and nonlinear recipe scaling metadata.

**Acceptance criteria / edge cases:** Tests cover kg/g, ml/l, eggs, cloves, whole chicken yield, incompatible units and fractional portions.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E2.2 — Inventory ledger

Dependencies: E2.1; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and in review.

Inventory quantities use the ingredient's canonical unit after exact dimensional conversion. Stock and batch events are append-only, and reservations affect availability independently of the physical balance. Retries reuse their original result. Prepared food retains its original preparation time and the recorded use window is only one part of [safe storage](../architecture/FOOD_STORAGE_GUIDANCE.md).

To protect existing history, an ingredient with inventory events cannot currently be merged, and a storage location with inventory history cannot be removed or retyped. These constraints remain until stable historical reference migration is supported.

### INV-001 — Event ledger and adjustments

**Requirement / rationale:** Local inventory by ingredient/product, storage and quantity; initial stock, purchase, harvest, gifts, waste, correction, transfer, preservation and consumption recorded as immutable events or compensations with actor/time/reason; balances derived atomically.

**Acceptance criteria / edge cases:** Replay/idempotency and concurrent updates preserve balances; transfer conserves quantity; correction history remains visible.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### INV-002 — Prepared food

**Requirement / rationale:** Track prepared batch/component, source recipe/version/event, actual yield, preparation timestamp, quantity remaining, storage method/location/date/history, reserved amount, consumption window, consumed/discarded status; freezing never resets preparation date.

**Acceptance criteria / edge cases:** Create roast/stock/sauce batches; split fridge/freezer; consume part into another dish; dates preserved and double deduction prevented.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### INV-003 — Confidence and indicative shelf life

**Requirement / rationale:** Represent exact/estimated stock and uncertainty; keep generic shelf-life notes only for raw ingredients in v1. Prepared food dates and safe storage/use windows core. Distinguish best-before vs use-by; do not imply smell/appearance proves safety.

**Acceptance criteria / edge cases:** Low confidence displayed; planner does not treat unknown as exact; unsafe or unverifiable prepared food flagged; no raw-product expiry workflow in v1.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## E2.3 — Recipe library

Dependencies: E2.2; previous milestone gate where applicable. Implement in a focused topic branch/PR (split only with traceability retained). All requirements below are Core and in review.

### RCP-001 — Structured recipes

**Requirement / rationale:** Generic ingredients with quality hints, substitutions, base portions, steps, active/passive/rest/ferment/marinade/defrost timing, equipment, yield, storage/reheat suitability, source/attribution, original locale and stored translations. Detailed authoritative steps and derived concise representation stored locally.

**Acceptance criteria / edge cases:** Scaling leaves source unchanged; concise view retains safety-critical times/temps; translation references same recipe version.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### RCP-002 — Lifecycle and versioning

**Requirement / rationale:** Draft/accepted/archived/rejected, tested derived from executions, favourite and needs-improvement independent flags; immutable version history; adult acceptance required for permanent library; distinguish unused from rejected; restore archived/rejected.

**Acceptance criteria / edge cases:** Accepted plan adds new recipes; rejected not repeatedly suggested; history/ratings point to correct version after editing.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### RCP-003 — Imports and exports

**Requirement / rationale:** Manual entry, recipe URL/web import, photos/handwritten/cookbook/doc import with local editing and validation, AI generation when enabled later; provenance, deduplication and shareable Markdown/JSON recipe/collection/ingredient exports. Do not bypass paywalls or assume reproduction rights.

**Acceptance criteria / edge cases:** Import malformed quantities safely; untrusted content never executed; no personal ratings/history in shared export; AI-dependent extraction can be deferred to M7 while manual review works.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

### RCP-004 — Personal recipe view

**Requirement / rationale:** Per-user default concise/detailed, temporary toggle in recipe view, responsive conventional pages, portion scaler; optional photos. No interactive cooking mode in v1.

**Acceptance criteria / edge cases:** Two users see different defaults; toggling does not change settings; offline cache later preserves both versions.

**Verification:** Automated unit/domain tests and relevant API integration/E2E checks for the acceptance cases; privacy/authorization and error paths where relevant. Evidence recorded in [traceability](../TRACEABILITY.md).

## Completion gate

- [ ] All epic acceptance criteria verified and linked to requirement IDs.
- [ ] Unit, integration, applicable end-to-end, security and accessibility checks pass.
- [ ] Migration, configuration, API and user documentation updated as applicable.
- [ ] No mandatory dependency unresolved; milestone review approved before proceeding.

The [M2 maintainer review](M2_REVIEW.md) records verification and unresolved criteria before the completion gate.
