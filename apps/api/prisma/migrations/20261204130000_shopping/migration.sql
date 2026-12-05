BEGIN;
CREATE TABLE shopping_lists (
 id uuid PRIMARY KEY, revision integer NOT NULL CHECK(revision>0), source_plan_id uuid REFERENCES meal_plans(id), source_plan_revision integer,
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array'), flexible_usage jsonb NOT NULL CHECK(jsonb_typeof(flexible_usage)='array'),
 warnings jsonb NOT NULL CHECK(jsonb_typeof(warnings)='array'), actor_id uuid NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((source_plan_id IS NULL) = (source_plan_revision IS NULL)), FOREIGN KEY(source_plan_id,source_plan_revision) REFERENCES meal_plan_revisions(plan_id,revision)
);
CREATE TABLE shopping_purchase_events (id uuid PRIMARY KEY, list_id uuid NOT NULL REFERENCES shopping_lists(id), item_id uuid, event_id uuid NOT NULL UNIQUE REFERENCES inventory_events(id), actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE stock_check_responses (id uuid PRIMARY KEY, ingredient_id uuid NOT NULL REFERENCES catalogue_ingredients(id), variant_id uuid REFERENCES catalogue_variants(id), location text NOT NULL, unit text NOT NULL, status text NOT NULL, revision integer NOT NULL CHECK(revision>0), actor_id uuid NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(), metadata jsonb NOT NULL DEFAULT '{}'::jsonb, UNIQUE NULLS NOT DISTINCT (ingredient_id,variant_id,location,unit));
COMMIT;
