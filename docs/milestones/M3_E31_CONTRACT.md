# E3.1 bounded contract

DALI's `GET /monet/status` is admin-only and returns `state`, pinned revision, reason, and boolean catalogue/purchases/prices/offers/coverage capabilities. All booleans are false for MONET 0.4.0 at `a127ba4`. The web UI uses this endpoint and exposes no credential entry or sync action while unsupported.

The future adapter boundary accepts only an origin that uses HTTPS, or explicitly approved loopback HTTP. The normalized food line is `externalId`, `version`, `productId`, decimal `quantity`, `unit` (`g`, `kg`, `ml`, `l`, `piece`), `purchasedOn`, `storeId`, and `deleted`. Extra fields, including finance fields, are rejected. A stable link wins; otherwise product, exact normalized quantity, store and date must identify exactly one local purchase. Ambiguity goes to review. A correction or deletion produces a fixed-precision delta for a future compensating ledger write. There is no live importer or cursor until MONET offers a scoped food-only feed with tombstones. Local purchase confirmation is scheduled for M4.

The sole owner of any future E3.1 migration is the import/ledger assignment. This bounded implementation adds no schema because it persists no external records or credentials. The API status contract is documented in OpenAPI by its controller. All live capabilities stay disabled.
