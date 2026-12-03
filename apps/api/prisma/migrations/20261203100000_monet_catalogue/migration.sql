BEGIN;
CREATE TABLE monet_catalogue_products (
 product_id uuid PRIMARY KEY,
 updated_at timestamptz NOT NULL,
 data jsonb NOT NULL,
 ingredient_id uuid REFERENCES catalogue_ingredients(id),
 variant_id uuid REFERENCES catalogue_variants(id),
 CHECK (ingredient_id IS NOT NULL OR variant_id IS NULL)
);
COMMIT;
