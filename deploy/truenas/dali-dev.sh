#!/bin/sh
set -eu
umask 077
repository=https://github.com/awesomnest/Dali

fail() { printf '%s\n' "$*" >&2; exit 1; }

init() {
  postgres=$(openssl rand -hex 32)
  migrator=$(openssl rand -hex 32)
  runtime=$(openssl rand -hex 32)
  redis=$(openssl rand -hex 32)
  encryption=$(openssl rand -base64 32)
  claim=$(openssl rand -hex 16)
  mkdir "$config" || fail "Use a new config directory, or keep your existing env files."
  printf 'POSTGRES_USER=postgres\nPOSTGRES_DB=dali\nPOSTGRES_PASSWORD=%s\nDALI_MIGRATOR_PASSWORD=%s\nDALI_RUNTIME_PASSWORD=%s\n' \
    "$postgres" "$migrator" "$runtime" > "$config/db.env"
  printf 'DATABASE_URL=postgresql://dali_migrator:%s@db:5432/dali\n' "$migrator" > "$config/migrate.env"
  printf 'DATABASE_URL=postgresql://dali_runtime:%s@db:5432/dali\nREDIS_URL=redis://:%s@redis:6379\nPRIVACY_ENCRYPTION_KEY=%s\nDALI_CLAIM_CODE=%s\n' \
    "$runtime" "$redis" "$encryption" "$claim" > "$config/api.env"
  printf 'REDIS_PASSWORD=%s\n' "$redis" > "$config/redis.env"
}

validate() {
  jq -e --arg tag "$1" '
    .layout == "truenas-custom-app" and
    (.run | type == "number" and . > 0 and . == floor) and
    (.commit | test("^[0-9a-f]{40}$")) and
    .tag == ("dev-" + (.run | tostring) + "-" + .commit[0:12]) and
    ($tag == "" or .tag == $tag) and
    (.images.db | test("^ghcr\\.io/awesomnest/dali-db@sha256:[0-9a-f]{64}$")) and
    (.images.api | test("^ghcr\\.io/awesomnest/dali-api@sha256:[0-9a-f]{64}$")) and
    (.images.redis | test("^docker\\.io/library/redis@sha256:[0-9a-f]{64}$"))
  ' "$2" >/dev/null
}

update() {
  exec 9>"$config/.update-lock"
  flock -n 9 || return 0
  state="$config/installed.json"
  compose="$config/installed.yaml"
  validate '' "$state" || fail 'Save the manifest for your installed TrueNAS Custom App first.'
  tag=$(curl -fsSL --max-time 30 'https://api.github.com/repos/awesomnest/Dali/releases?per_page=100' |
    jq -er '[.[] | select(.prerelease and (.draft | not)) | .tag_name |
      select(test("^dev-[1-9][0-9]*-[0-9a-f]{12}$")) |
      {tag: ., run: (split("-")[1] | tonumber)}] | max_by(.run).tag')
  work=$(mktemp -d "$config/.update.XXXXXXXX")
  trap 'rm -rf -- "$work"' EXIT HUP INT TERM
  curl -fsSL --max-time 30 "$repository/releases/download/$tag/dali-dev.json" -o "$work/latest.json"
  validate "$tag" "$work/latest.json" || fail "Invalid manifest for $tag."
  if ! jq -e --slurpfile installed "$state" '.run > $installed[0].run' "$work/latest.json" >/dev/null; then
    printf '%s\n' 'DALI dev is up to date.'
    return
  fi

  # Only image lines from the known installed release may change.
  awk -v old_db="$(jq -r '.images.db' "$state")" -v new_db="$(jq -r '.images.db' "$work/latest.json")" \
    -v old_api="$(jq -r '.images.api' "$state")" -v new_api="$(jq -r '.images.api' "$work/latest.json")" \
    -v old_redis="$(jq -r '.images.redis' "$state")" -v new_redis="$(jq -r '.images.redis' "$work/latest.json")" '
    function image(ref) { return "    image: \"" ref "\"" }
    $0 == image(old_db) { $0 = image(new_db); db++ }
    $0 == image(old_api) { $0 = image(new_api); api++ }
    $0 == image(old_redis) { $0 = image(new_redis); redis++ }
    { print }
    END { if (db != 1 || api != 2 || redis != 1) exit 1 }
  ' "$compose" > "$work/next.yaml" || fail 'Saved YAML does not match the recorded release.'
  options=$(jq -n --rawfile yaml "$work/next.yaml" '{custom_compose_config_string: $yaml}')
  midclt call -job app.update "$app" "$options" >/dev/null
  mv "$work/next.yaml" "$compose"
  mv "$work/latest.json" "$state"
  printf 'Deployed %s to %s\n' "$tag" "$app"
}

case "${1:-}" in
  init) [ "$#" -eq 2 ] || fail 'Usage: dali-dev.sh init /path/to/config'
    config=$2; init ;;
  update) [ "$#" -eq 3 ] || fail 'Usage: dali-dev.sh update /path/to/config app-name'
    config=$2; app=$3; update ;;
  *) fail 'Usage: dali-dev.sh init /path/to/config or dali-dev.sh update /path/to/config app-name' ;;
esac
