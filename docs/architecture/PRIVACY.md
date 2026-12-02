# Privacy and security architecture

Privacy by default is mandatory. Enforce at application boundary, not by prompt alone. Local accounts and household storage; optional integrations disabled until configured. No telemetry by default. No personal data in source control or fixtures.

| Boundary | Allowed by default when enabled | Excluded from AI |
|---|---|---|
| Household | Aggregate attendance, age groups, portion needs, relevant restrictions/preferences | Names, birth dates, home address, account identifiers |
| Calendar | Derived anonymous counts, absence, guests, prep constraints | Raw titles/descriptions, locations, attendees, links, event IDs and private schedule |
| MONET | Generic food quantities, relevant product/price aggregates | Raw receipts, unrelated transactions, account/balance data, financial identifiers |
| Recipes/feedback | Relevant ingredients, sanitized ratings/reasons, recipe content | Personal comments or imported identifiers unless sanitized/explicitly permitted |
| Weather/season | Relevant conditions/seasonal availability | Precise address or unnecessary location |
| Credentials | Never part of AI data | All passwords, tokens, API keys, auth headers |

Consent is explicit, scoped, revocable and cannot permit credentials or unrelated private finance to leak. Raw schedule details are not automatically allowed; optional extra context must be sanitized and approved. Show preview of actual outgoing payload; audits contain metadata, not unnecessary sensitive content; configurable retention. Free-text notes/documents and provider responses untrusted; sanitize/allowlist locally, block prompt-injection-driven tool access. No AI direct DB, calendar or MONET access. Local AI follows same rules.

Security baseline: Argon2id, secure rotating session cookies, CSRF protection, throttles, role checks for each API, least privilege DB runtime/migrator separation, encrypted provider tokens and backups, atomic append-only audit events. Approved external endpoint configuration, SSRF protections/redirect policy, timeouts/size limits; intentional local endpoints require trusted admin and clear policy. Use HTTPS for real data. PWA cache scoped to authenticated user and cleared on logout. Protect secrets in logs, backups and exports; shareable templates scrub private data. Web Push privacy mode redacts lock-screen content. Security tests include role matrix, replay, injection, consent revocation, hostile URL/import, cross-user cache and network-denied core.
