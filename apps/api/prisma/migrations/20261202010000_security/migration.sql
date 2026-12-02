ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('ADMIN', 'ADULT', 'CHILD'));
ALTER TABLE users ADD COLUMN locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'sk'));
CREATE TABLE auth_sessions (
  id UUID PRIMARY KEY, family_id UUID NOT NULL, user_id UUID NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX auth_sessions_family_idx ON auth_sessions(family_id);
CREATE TABLE audit_events (
  id UUID PRIMARY KEY, actor_id UUID REFERENCES users(id), action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE privacy_consents (
  scope TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID NOT NULL REFERENCES users(id), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE integration_credentials (
  provider TEXT PRIMARY KEY, ciphertext TEXT NOT NULL,
  updated_by UUID NOT NULL REFERENCES users(id), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
