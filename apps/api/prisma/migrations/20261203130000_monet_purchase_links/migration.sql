BEGIN;
CREATE TABLE monet_purchase_links (
 line_id uuid PRIMARY KEY REFERENCES monet_purchase_reviews(line_id),
 local_event_id uuid NOT NULL UNIQUE REFERENCES inventory_events(id),
 actor_id uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
