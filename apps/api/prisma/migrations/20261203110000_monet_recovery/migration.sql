BEGIN;
CREATE TABLE monet_recovery_state (id boolean PRIMARY KEY DEFAULT true CHECK (id), generation integer NOT NULL DEFAULT 0 CHECK (generation >= 0));
INSERT INTO monet_recovery_state (id) VALUES (true);
ALTER TABLE monet_purchase_reviews ADD COLUMN recovery_pending boolean NOT NULL DEFAULT false;
ALTER TABLE monet_catalogue_products ADD COLUMN recovery_pending boolean NOT NULL DEFAULT false;
COMMIT;
