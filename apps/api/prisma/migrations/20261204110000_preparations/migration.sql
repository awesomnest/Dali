BEGIN;
CREATE TABLE preparation_graphs (
 id uuid PRIMARY KEY, revision integer NOT NULL CHECK (revision>0), source_plan_id uuid REFERENCES meal_plans(id), source_plan_revision integer,
 nodes jsonb NOT NULL CHECK(jsonb_typeof(nodes)='array'), edges jsonb NOT NULL CHECK(jsonb_typeof(edges)='array'),
 actor_id uuid NOT NULL REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((source_plan_id IS NULL) = (source_plan_revision IS NULL)), FOREIGN KEY(source_plan_id,source_plan_revision) REFERENCES meal_plan_revisions(plan_id,revision)
);
CREATE TABLE preparation_reservation_bindings (
 reservation_id uuid PRIMARY KEY REFERENCES inventory_reservations(id), graph_id uuid NOT NULL REFERENCES preparation_graphs(id)
);
CREATE TABLE recipe_executions (
 id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES users(id), recipe_id uuid NOT NULL, recipe_version integer NOT NULL,
 occurred_at timestamptz NOT NULL, data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'), created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(recipe_id,recipe_version) REFERENCES recipe_versions(recipe_id,version)
);
CREATE TABLE preparation_node_executions (
 graph_id uuid NOT NULL REFERENCES preparation_graphs(id), node_id uuid NOT NULL, execution_id uuid PRIMARY KEY REFERENCES recipe_executions(id)
);
CREATE TABLE recipe_execution_corrections (
 id uuid PRIMARY KEY, execution_id uuid NOT NULL UNIQUE REFERENCES recipe_executions(id), actor_id uuid NOT NULL REFERENCES users(id), reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
