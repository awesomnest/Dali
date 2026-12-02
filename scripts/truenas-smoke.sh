#!/bin/sh
set -eu
work=$(mktemp -d)
export COMPOSE_PROJECT_NAME="dali-truenas-ci-$$"
export COMPOSE_FILE=deploy/truenas/compose.yaml
export DALI_API_IMAGE="${DALI_TEST_TRUENAS_IMAGE:-dali-truenas:ci}"
export DALI_DB_IMAGE="$COMPOSE_PROJECT_NAME-db"
export DALI_REDIS_IMAGE=redis:8.8.4-alpine
export DALI_CONFIG_DIR="$work/config"
export DALI_BIND_IP=127.0.0.1 DALI_PORT="${DALI_TEST_TRUENAS_PORT:-18081}"
export E2E_BASE_URL="http://$DALI_BIND_IP:$DALI_PORT/" DALI_E2E_SECURE_COOKIES=false
cleanup() { docker compose down -v --remove-orphans; rm -rf -- "$work"; }
trap cleanup EXIT HUP INT TERM
python3 deploy/truenas/dali-dev.py init "$DALI_CONFIG_DIR" --bind "$DALI_BIND_IP" --port "$DALI_PORT"
if [ -z "${DALI_TEST_TRUENAS_IMAGE:-}" ]; then
  docker build --target truenas --file apps/api/Dockerfile --tag "$DALI_API_IMAGE" .
fi
docker build --tag "$DALI_DB_IMAGE" deploy/postgres
docker compose up --wait
printf '%s\n' 'synthetic-password-for-e2e' | docker compose run --rm --no-deps -T \
  -e BOOTSTRAP_ADMIN_EMAIL=admin@example.invalid migrate npm run bootstrap --workspace @dali/api
curl -fsS "${E2E_BASE_URL}api/ready" >/dev/null
curl -fsS "${E2E_BASE_URL}api/docs-json" | node --input-type=module -e "
  import {readFileSync} from 'node:fs';
  const doc = JSON.parse(readFileSync(0, 'utf8'));
  if (!doc.paths['/api/auth/login']) process.exit(1);
"
npm run test:e2e -- --output "$work/playwright"
