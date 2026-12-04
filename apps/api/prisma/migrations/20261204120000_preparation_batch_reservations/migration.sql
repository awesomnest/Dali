BEGIN;
CREATE TABLE preparation_batch_reservations (
 id uuid PRIMARY KEY, graph_id uuid NOT NULL REFERENCES preparation_graphs(id), edge_id uuid NOT NULL, node_id uuid NOT NULL,
 batch_id uuid NOT NULL REFERENCES prepared_batches(id), location text NOT NULL, quantity numeric(20,6) NOT NULL CHECK(quantity>0),
 actor_id uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE preparation_batch_reservation_releases (
 reservation_id uuid PRIMARY KEY REFERENCES preparation_batch_reservations(id), actor_id uuid NOT NULL REFERENCES users(id), reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
