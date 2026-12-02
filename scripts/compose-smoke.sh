#!/bin/sh
set -eu
export COMPOSE_PROJECT_NAME="dali-ci-$$"
export DALI_HTTP_PORT="${DALI_TEST_HTTP_PORT:-18080}"
export E2E_BASE_URL="http://127.0.0.1:${DALI_HTTP_PORT}/"
export POSTGRES_PASSWORD=synthetic_postgres DALI_MIGRATOR_PASSWORD=synthetic_migrator DALI_RUNTIME_PASSWORD=synthetic_runtime REDIS_PASSWORD=synthetic_redis
export MIGRATOR_DATABASE_URL=postgresql://dali_migrator:synthetic_migrator@db:5432/dali
export DATABASE_URL=postgresql://dali_runtime:synthetic_runtime@db:5432/dali REDIS_URL=redis://:synthetic_redis@redis:6379
export PRIVACY_ENCRYPTION_KEY=BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=
cleanup() { docker compose down -v --remove-orphans; }
trap cleanup EXIT HUP INT TERM
# Confirm configuration rejects a missing secret independently of any local .env.
if env -u POSTGRES_PASSWORD docker compose --env-file /dev/null config -q >/dev/null 2>&1; then echo 'Missing secret accepted' >&2; exit 1; fi
docker compose build
docker compose up -d --wait
printf '%s\n' 'synthetic-password-for-e2e' | docker compose run --rm -T -e BOOTSTRAP_ADMIN_EMAIL=admin@example.invalid migrate sh -c 'npm run bootstrap --workspace @dali/api'
docker compose exec -T api node -e "if (process.getuid() === 0) process.exit(1)"
docker compose exec -T api node -e "const n=require('net'),s=n.connect({host:'1.1.1.1',port:443,timeout:2000});s.on('connect',()=>process.exit(1));s.on('error',()=>process.exit(0));s.on('timeout',()=>process.exit(0))"
# Rerun the first-install migration job and verify readiness on the initialized database.
docker compose run --rm -T migrate
curl --fail --silent "${E2E_BASE_URL}api/ready" >/dev/null
npm run test:e2e
