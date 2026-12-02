#!/bin/sh
set -eu
work=$(mktemp -d)
export COMPOSE_PROJECT_NAME="dali-truenas-ci-$$"
export COMPOSE_FILE="$work/compose.yaml"
api_image="${DALI_TEST_TRUENAS_IMAGE:-dali-truenas:ci}"
db_image="$COMPOSE_PROJECT_NAME-db"
redis_image=$(docker compose -f compose.yaml config --no-interpolate --format json | jq -er '.services.redis.image')
port="${DALI_TEST_TRUENAS_PORT:-18081}"
export E2E_BASE_URL="http://127.0.0.1:$port/" DALI_E2E_SECURE_COOKIES=false

sed -e "s|DALI_RELEASE_DB_IMAGE|$db_image|g" \
  -e "s|DALI_RELEASE_API_IMAGE|$api_image|g" \
  -e "s|DALI_RELEASE_REDIS_IMAGE|$redis_image|g" \
  -e "s|/mnt/tank/apps/dali-dev|$work|g" \
  -e "s|18482|$port|g" deploy/truenas/compose.yaml > "$COMPOSE_FILE"

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then docker compose logs db redis migrate api || true; fi
  docker compose down --remove-orphans
  docker run --rm --entrypoint chown --volume "$work:/work" "$redis_image" \
    -R "$(id -u):$(id -g)" /work/postgres /work/redis
  rm -rf -- "$work"
}
mkdir "$work/postgres" "$work/redis"
trap cleanup EXIT HUP INT TERM
sh deploy/truenas/dali-dev.sh init "$work/config"
docker run --rm --entrypoint chown --volume "$work/redis:/data" "$redis_image" 999:1000 /data
docker run --rm --entrypoint chown --volume "$work/postgres:/data" "$redis_image" 70:70 /data
if [ -z "${DALI_TEST_TRUENAS_IMAGE:-}" ]; then
  docker build --target truenas --file apps/api/Dockerfile --tag "$api_image" .
fi
docker build --tag "$db_image" deploy/postgres
docker compose up --wait
curl -fsS "${E2E_BASE_URL}api/ready" >/dev/null
curl -fsS "${E2E_BASE_URL}api/docs-json" | jq -e '.paths["/api/auth/login"]' >/dev/null
DALI_E2E_CLAIM_CODE=$(sed -n 's/^DALI_CLAIM_CODE=//p' "$work/config/api.env") \
  npm run test:e2e -- --output "$work/playwright-claim"
# Both test passes use the same synthetic account. Clear only test login counters
# so the persisted rate limiter does not reject the second pass.
docker compose exec -T redis sh -c 'export REDISCLI_AUTH="$REDIS_PASSWORD"; redis-cli --scan --pattern "dali:login:*" | xargs -r redis-cli DEL >/dev/null'
# A TrueNAS app update recreates containers while retaining the NAS datasets.
docker compose down
docker compose up --wait
npm run test:e2e -- --output "$work/playwright"
