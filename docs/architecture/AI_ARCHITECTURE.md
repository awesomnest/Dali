# AI architecture (M7)

AI is optional, independently configured and disabled by default. Use MONET-style OpenAI/Azure OpenAI/Gemini/local compatible model settings, encrypted keys, environment fallback, connection test, bounded request/model fallback. Provider changes do not lose learned preferences; DALI stores history.

## Orchestration

1. Scheduled or manual run snapshots structured settings, attendance constraints, inventory/confidence, stored batch dates and quantity, ratings high/low by reason, recent usage across weeks, recurrence/event reservations, equipment/time, budget, regional weather and seasonality, confirmed/forecast harvest separately, relevant offers/value evidence. Filter, aggregate and render Markdown for AI only; preview payload. Never treat generated Markdown as configuration authority.
2. AI proposes typed menu slots/flexible pools and linked preparation DAG, reusing known recipe/version IDs. New recipe drafts specify generic ingredients, units, timing, storage and outputs. Resolve known recipes locally; generate/import missing details in separate bounded calls. Store original/detailed/concise/translated representations locally.
3. Local validation checks schemas, references, units/quantities, dietary restrictions, hard repetition, recurrence, time/equipment, attendance, DAG, safe prepared food windows and capacity/reservations. Surface infeasible conflicts. Unknown input not fabricated. AI may repair bounded stage errors, never bypass validation.
4. Deterministic calculations produce shopping net of inventory, flexible expected consumption (not all pool options), preparation schedule and budget coverage. Separate optional bulk; no major changes for discounts alone.
5. Adults review and edit; one approval activates; regenerate individual meal with dependent revalidation. Persist stages, retry idempotently and show failures; manual planning works without AI.

## Adaptation

Within rules automatically adapt recipe selection based on ratings, recency, cost relevance, ease and storage; propose permanent preference changes for adult approval; never override hard constraints. Dynamic qualitative nutritional balance across recent and proposed meals; no persistent nutrition scores or calorie tracking. High ratings for convenience food do not justify excessive repetition. Respect configured familiar/new ratio and explicit exemptions. Missing feedback unknown; rejected distinct from unused.

## Statistical consumption is local

Model residual staple use from quantity purchase history (not prices), explicit recipe events, attendance, historical corrections and season. No estimates for absent or confirmed-covered participants; use residual for uncovered group, late execution reverses estimates. Quantities/confidence and model provenance local. Exact algorithm and tests to be finalized M7; start conservative, avoid false precision, use exception checks.

## Failure and privacy

No direct tool execution by model, no raw calendar/receipt/PI/secrets. Treat recipe import and web text as untrusted. Schema validation, allowlists, bounded retries, timeouts, consent and audit metadata. Provider outages cannot block manual core. See [privacy](PRIVACY.md).
