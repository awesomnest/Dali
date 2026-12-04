# MONET integration (M3)

Optional independent adapter to [MONET](https://github.com/awesomnest/monet). The MONET README documents receipt line items, bilingual catalogue, variants, mappings, unit-normalized price history, promotional offers and shopping lists. It also documents development OpenAPI at /api/v1/openapi.json. MONET PR #15 provides a dedicated `food.read` service contract; the [merged contract audit](../milestones/M3_MONET_LIVE_CONTRACT.md) pins MONET 0.4.1 revision 92e4695 and records its routes and limits. The generated OpenAPI, synthetic service responses and local HTTP transport were checked against an isolated MONET instance.

## Consumer contract

| Capability | DALI consumer |
|---|---|
| Product/variant/category mappings | Generic ingredient review and catalogue sync |
| Food purchase lines, quantity, unit, date, stable IDs/version | Inventory addition/reconciliation |
| Corrections/removals and sync cursor | Compensating ledger event |
| Comparable historical unit prices/coverage | On-demand value assessment by DALI in M5 |
| Relevant current promotion validity/terms | Offer matching |

Use versioned, least-privilege read access; no MONET DB or direct identity dependence. Store credentials encrypted, validate configured host, bounded timeouts/backoff, test connection, health and disconnect. Only ingest food fields needed; nonfood and financial account details excluded. DALI owns its catalogue mappings, inventory, shopping lists and recipes. Optional shopping list sync may be reviewed if API supports it; no requirement for MONET to function.

## Reconciliation

Use stable external receipt line/version keys, idempotent ledger import, cursor plus overlap, corrections via compensation. Match existing confirmed purchases cautiously by product/quantity/store/date and explicit linkage where possible; ambiguous matches review, no blind merges. Test both import-before-confirm and confirm-before-import, partial packages, corrections, replays, failed pages and concurrent confirmation. Disconnect preserves local balances and history.

## Price boundary

DALI discovers current discounts and computes attractiveness from MONET historical data where available; MONET is authoritative for history. No independent historical prices, no native receipt scanning. Do not claim good value without comparable evidence. No external price history in standalone mode; budgets disclose incomplete coverage. DALI can estimate purchase quantities independent of price history.

M3 gate: verify actual MONET API version/auth and scopes; document supported endpoints and any upstream work separately. Use mock/contract tests and a supported instance before calling integration complete.
