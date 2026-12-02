# Conceptual data model

This is a logical model, not a final Prisma schema. IDs and numeric scales selected during implementation; quantities fixed precision; all times stored as instants plus relevant local date/timezone. Historical references retained.

| Entity | Key fields / relationships |
|---|---|
| Household, User, Member | one household; role; optional member-user link, age group, portion defaults, preferences, attendance; guest scoped to event |
| HouseholdSetting, UserSetting | structured typed constraints, mandatory/preferred, qualitative notes, locale, view and dashboard settings, revisions |
| MealType, Recurrence, AttendanceOverride | custom meal mode, rules, dates, exceptions, participant counts |
| Equipment, StorageLocation | type, capacity/fullness, seasonal notes, constraints |
| Ingredient, Alias, UnitConversion | EN/SK names, category, base unit, approximate flags, shelf-life reference, yields, substitutes |
| Product, Variant, ProductIngredientMap | brand, package size, attributes, external/retailer aliases, mapping confidence |
| InventoryEvent | idempotency key, item/batch, signed quantity/unit, location, source/type, actor, time, compensation link |
| InventoryBalance, Reservation | projection; reserved vs available; plan/event owner; status/expiry of reservation not product expiration |
| PreparedBatch, StorageTransfer | recipe/version/execution source, yield, prepared date, location/storage mode/date/history, remaining qty, use guidance |
| Recipe, RecipeVersion, IngredientLine, Instruction | source, locale/translation, lifecycle and tags, base portions, generic inputs, output components, duration/equipment, detailed/concise steps |
| Plan, PlanRevision, MealSlot, FlexibleOption | date/period, meal type, recipe version, portions, attendance, approval, history, option usage |
| PreparationTask, DependencyEdge | DAG, planned yield, required component, reservation, relative timing |
| Execution, ExecutionIngredient, Participation | actual cooked portions/yield, per-item overrides, people served, stored vs consumed; time and source |
| ConsumptionEstimate, ConsumptionModel | residual scope per meal/person group/time, confidence, reversals, calibration from purchases/reconciliation |
| Feedback | execution/version, rater, quick fields, optional observations, pending state, later reheat feedback |
| ShoppingList, Item, PurchaseConfirmation | generated vs manual values, actual package/quantity, store, checkoff, confirmation/idempotency |
| ExternalConnection, SyncCursor, ExternalMapping, ImportReview | encrypted credential reference, scoped adapter, stable external source IDs, import/reconcile state |
| Retailer, Offer | followed region/loyalty/validity/current advertised price/source; no independent historical price series |
| CalendarRule, CalendarEventRef, Classification | local access and overrides; derived anonymized constraints only |
| SeasonalEvent, EventOccurrence, EventTask | recurrence, menus, lead time, guests, budget, reservations |
| ProduceSource, AnnualPlanting, HarvestForecast, HarvestEvent | count, status, variety, forecast range/window, actual quantities, preservation link |
| AIConfig, PlanningRun, StageResult, Consent, AuditEvent | independent providers, sanitized context metadata, retry/checkpoint, permission, redacted append-only audit |
| Notification, PushSubscription, OfflineOperation | quiet hours, privacy mode, delivery/idempotency, versioned outbox |

## Required state transitions

Recipe draft → accepted → archived (restore possible); rejected distinct from unused; tested derived from execution, favourite and improvement flags independent. Plan draft → approved revision → subsequent reviewed/validated revision. Purchase pending → confirmed/reconciled; corrected via compensations. Batch prepared → fridge/frozen/other suitable storage → reserved/part-consumed/consumed/discarded; original preparation date persists. Forecast → confirmation → inventory event; forecast alone never adds stock.

## Quantity accounting

Physical balance = opening + confirmed additions − explicit uses − residual estimated uses ± corrections/transfers. Reservation affects available only. Store estimate provenance and confidence, avoid false precision. For reference portions R and actual portions A, linear ingredient quantity = base quantity × A/R; nonlinear metadata and actual overrides take precedence. Actual people served are independent of A. Explicit execution reverses overlapping estimated usage, not unrelated consumption. Prepared food output is a new batch, not a second purchase; downstream use consumes batch, not its raw inputs again.
