BEGIN;
CREATE TABLE feedback_responses (
 execution_id uuid NOT NULL REFERENCES recipe_executions(id), actor_id uuid NOT NULL REFERENCES users(id),
 revision integer NOT NULL CHECK (revision > 0), quick jsonb NOT NULL CHECK (jsonb_typeof(quick) = 'object'),
 details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'object'), created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (execution_id,actor_id)
);
CREATE TABLE feedback_reheatings (
 id uuid PRIMARY KEY, execution_id uuid NOT NULL REFERENCES recipe_executions(id), actor_id uuid NOT NULL REFERENCES users(id),
 storage_method text NOT NULL CHECK (storage_method IN ('fridge','freezer','other')), quality integer CHECK (quality BETWEEN 1 AND 5),
 comments text NOT NULL DEFAULT '', observed_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
