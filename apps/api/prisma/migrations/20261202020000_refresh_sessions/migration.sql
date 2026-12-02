-- Legacy session tokens cannot be distinguished from refresh tokens; revoke them on upgrade.
UPDATE auth_sessions SET revoked_at = now() WHERE revoked_at IS NULL;
ALTER TABLE auth_sessions ADD COLUMN access_hash TEXT;
ALTER TABLE auth_sessions ADD COLUMN access_expires_at TIMESTAMPTZ;
ALTER TABLE auth_sessions ADD COLUMN family_expires_at TIMESTAMPTZ;
CREATE UNIQUE INDEX auth_sessions_access_hash_key ON auth_sessions(access_hash);
