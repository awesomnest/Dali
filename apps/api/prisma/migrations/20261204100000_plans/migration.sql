BEGIN;
CREATE TABLE plan_meal_types (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  types jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(types) = 'array')
);
INSERT INTO plan_meal_types(id) VALUES (true);
CREATE TABLE meal_plans (
  id uuid PRIMARY KEY,
  current_revision integer NOT NULL CHECK (current_revision > 0),
  approved_revision integer CHECK (approved_revision > 0 AND approved_revision <= current_revision),
  updated_by uuid NOT NULL REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE meal_plan_revisions (
  plan_id uuid NOT NULL REFERENCES meal_plans(id),
  revision integer NOT NULL CHECK (revision > 0),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  actor_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, revision)
);
CREATE TABLE meal_plan_approvals (
  id uuid PRIMARY KEY,
  plan_id uuid NOT NULL,
  revision integer NOT NULL,
  actor_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plan_id, revision) REFERENCES meal_plan_revisions(plan_id, revision)
);
CREATE TABLE meal_plan_comments (
  id uuid PRIMARY KEY,
  plan_id uuid NOT NULL REFERENCES meal_plans(id),
  revision integer NOT NULL,
  actor_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plan_id, revision) REFERENCES meal_plan_revisions(plan_id, revision)
);
COMMIT;
