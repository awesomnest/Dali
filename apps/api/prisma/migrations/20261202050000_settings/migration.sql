BEGIN;

CREATE TABLE household_settings (
  household_id INTEGER PRIMARY KEY REFERENCES household(id),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  "values" JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof("values") = 'object')
);
INSERT INTO household_settings (household_id) SELECT id FROM household;

CREATE TABLE user_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  "values" JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof("values") = 'object')
);

CREATE TABLE household_onboarding (
  path TEXT PRIMARY KEY CHECK (path IN ('quick', 'comprehensive')),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  steps JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(steps) = 'object')
);
INSERT INTO household_onboarding (path) VALUES ('quick'), ('comprehensive');

COMMIT;
