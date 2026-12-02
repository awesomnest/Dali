BEGIN;
CREATE TABLE inventory_commands (
  key text PRIMARY KEY, actor_id uuid NOT NULL REFERENCES users(id), request_hash text NOT NULL,
  response jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory_events (
  id uuid PRIMARY KEY, command_key text NOT NULL, actor_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL, ingredient_id uuid NOT NULL REFERENCES catalogue_ingredients(id),
  variant_id uuid REFERENCES catalogue_variants(id), location text NOT NULL, unit text NOT NULL,
  delta numeric(20,6) NOT NULL, reserved_delta numeric(20,6) NOT NULL DEFAULT 0,
  confidence text NOT NULL, uncertainty text NOT NULL, reason text NOT NULL, source text NOT NULL,
  compensates_id uuid REFERENCES inventory_events(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory_reservations (
  id uuid PRIMARY KEY, ingredient_id uuid NOT NULL REFERENCES catalogue_ingredients(id),
  variant_id uuid REFERENCES catalogue_variants(id), location text NOT NULL, unit text NOT NULL,
  quantity numeric(20,6) NOT NULL CHECK(quantity > 0), actor_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory_reservation_releases (
  reservation_id uuid PRIMARY KEY REFERENCES inventory_reservations(id), actor_id uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE prepared_batches (
 id uuid PRIMARY KEY, name text NOT NULL, actual_yield numeric(20,6) NOT NULL CHECK(actual_yield > 0), unit text NOT NULL,
 prepared_at timestamptz NOT NULL, source text NOT NULL, consume_by timestamptz, confidence text NOT NULL,
 uncertainty text NOT NULL, actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE prepared_batch_events (
 id uuid PRIMARY KEY, command_key text NOT NULL, batch_id uuid NOT NULL REFERENCES prepared_batches(id),
 actor_id uuid NOT NULL REFERENCES users(id), kind text NOT NULL, location text NOT NULL, storage_method text NOT NULL,
 delta numeric(20,6) NOT NULL, reserved_delta numeric(20,6) NOT NULL DEFAULT 0, reason text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
