BEGIN;
CREATE TABLE monet_sync_cursors (feed text PRIMARY KEY, cursor text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE monet_purchase_reviews (
 line_id uuid PRIMARY KEY, line_version integer NOT NULL CHECK (line_version > 0), updated_at timestamptz NOT NULL,
 data jsonb NOT NULL, applied_version integer, applied_ingredient_id uuid REFERENCES catalogue_ingredients(id),
 applied_variant_id uuid REFERENCES catalogue_variants(id), applied_location text, applied_unit text,
 applied_quantity numeric(20,6), last_event_id uuid REFERENCES inventory_events(id),
 CHECK (applied_version IS NULL OR applied_version <= line_version)
);
COMMIT;
