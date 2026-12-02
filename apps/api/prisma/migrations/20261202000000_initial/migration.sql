CREATE TABLE "users" (
  "id" UUID NOT NULL,
  "email" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" TEXT NOT NULL CHECK ("role" IN ('ADMIN', 'ADULT', 'CHILD')),
  "locale" TEXT NOT NULL DEFAULT 'en' CHECK ("locale" IN ('en', 'sk')),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE auth_sessions (
  id UUID PRIMARY KEY, family_id UUID NOT NULL, user_id UUID NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE, access_hash TEXT UNIQUE,
  access_expires_at TIMESTAMPTZ, family_expires_at TIMESTAMPTZ, expires_at TIMESTAMPTZ NOT NULL,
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
