#!/bin/sh
set -eu
: "${DALI_MIGRATOR_PASSWORD:?}" "${DALI_RUNTIME_PASSWORD:?}"
psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=ON_ERROR_STOP=1 \
  --set=migrator_password="$DALI_MIGRATOR_PASSWORD" --set=runtime_password="$DALI_RUNTIME_PASSWORD" <<'SQL'
CREATE ROLE dali_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE dali_runtime LOGIN PASSWORD :'runtime_password';
ALTER DATABASE dali OWNER TO dali_migrator;
ALTER SCHEMA public OWNER TO dali_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO dali_runtime;
SQL
