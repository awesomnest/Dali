BEGIN;
CREATE TABLE catalogue_ingredients (id uuid PRIMARY KEY, data jsonb NOT NULL, merged_into uuid REFERENCES catalogue_ingredients(id));
CREATE TABLE catalogue_products (id uuid PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE catalogue_variants (id uuid PRIMARY KEY, data jsonb NOT NULL, product_id uuid NOT NULL REFERENCES catalogue_products(id), ingredient_id uuid REFERENCES catalogue_ingredients(id));
CREATE TABLE catalogue_candidates (id uuid PRIMARY KEY, data jsonb NOT NULL, ingredient_id uuid REFERENCES catalogue_ingredients(id));
INSERT INTO catalogue_ingredients(id,data) VALUES
('d4110000-0000-4000-8000-000000000001','{"nameEn":"Pasta","nameSk":"Cestoviny","aliasesEn":["pasta"],"aliasesSk":["cestoviny"],"category":"grains","canonicalUnit":"g","shelfLife":"","seasonality":"","storage":"","substitutions":[],"conversions":{}}'),
('d4110000-0000-4000-8000-000000000002','{"nameEn":"Egg","nameSk":"Vajce","aliasesEn":["eggs"],"aliasesSk":["vajcia"],"category":"eggs","canonicalUnit":"piece","shelfLife":"","seasonality":"","storage":"","substitutions":[],"conversions":{}}'),
('d4110000-0000-4000-8000-000000000003','{"nameEn":"Garlic","nameSk":"Cesnak","aliasesEn":["garlic"],"aliasesSk":["cesnak"],"category":"vegetables","canonicalUnit":"g","shelfLife":"","seasonality":"","storage":"","substitutions":[],"conversions":{}}'),
('d4110000-0000-4000-8000-000000000004','{"nameEn":"Chicken","nameSk":"Kurča","aliasesEn":["chicken"],"aliasesSk":["kurča"],"category":"meat","canonicalUnit":"g","shelfLife":"","seasonality":"","storage":"","substitutions":[],"conversions":{}}') ON CONFLICT(id) DO NOTHING;
COMMIT;
