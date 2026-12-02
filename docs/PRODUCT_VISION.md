# Product vision

DALI manages a household's food from purchase or harvest through inventory, recipes, planned meals, preparation, leftovers and feedback. Its purpose is to reduce planning effort and waste, provide healthy variety and fit real household routines. The application owns the data and deterministic operations; AI is optional and proposes rather than controls.

## Principles

- Privacy by default, self-hosted, one household per deployment initially, EN/SK, metric units, shared MONET design language.
- Household settings are configurable, never hardcoded to one family's needs. Structured settings are authoritative; Markdown is generated only for AI input.
- Manual workflows remain usable without internet, AI, MONET or Google Calendar. AI is introduced after local data and integrations.
- Maximise automation with minimal administration: explicit recipe execution plus residual statistical staple consumption and exception checks.
- Recipes are generic and reusable; purchasing preferences govern specific products. Prepared components can span meals and weeks.
- Ratings improve relevance but cannot displace dietary variety, safety or hard household rules. No calorie/macro tracking or permanent nutrition scores.
- Discounts are relevant shopping assistance, not advertising; MONET is authoritative for historical prices, DALI evaluates value from those data. No independent price history or receipt scanner.
- Adults collaborate; either adult may approve; child profiles need no login, restricted child accounts optional.

## Non-goals

No financial ledger, full gardening management, social platform, compulsory cloud, calorie tracker, automatic grocery purchase, or initial multi-household tenancy. See [deferred features](STRETCH_GOALS.md).

## Success indicators (proposed, not fixed targets)

Track completion of plan-to-shopping-to-cooking workflow, frequency of useful inventory corrections, reuse of stored preparations and optional feedback completion without sending household telemetry. Evaluate usability with synthetic households. No claimed outcomes before testing.
