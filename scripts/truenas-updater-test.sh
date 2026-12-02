#!/bin/sh
set -eu
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT HUP INT TERM
export TEST_RELEASE_DIR="$work"
export PATH="$work/bin:$PATH"
mkdir "$work/bin"
sh deploy/truenas/dali-dev.sh init "$work/config"
for name in db api migrate redis; do test -s "$work/config/$name.env"; done

manifest() {
  run=$1
  sha=$(printf '%040d' "$run")
  digest=$(printf '%064d' "$run")
  jq -n --argjson run "$run" --arg commit "$sha" --arg digest "$digest" '
    {run: $run, commit: $commit, tag: ("dev-" + ($run|tostring) + "-" + $commit[0:12]),
     layout: "truenas-custom-app", images: {
       db: ("ghcr.io/awesomnest/dali-db@sha256:" + $digest),
       api: ("ghcr.io/awesomnest/dali-api@sha256:" + $digest),
       redis: ("docker.io/library/redis@sha256:" + $digest)}}'
}
manifest 5 > "$work/config/installed.json"
manifest 6 > "$work/latest.json"
state="$work/config/installed.json"
yaml="$work/config/installed.yaml"
sed -e "s|DALI_RELEASE_DB_IMAGE|$(jq -r '.images.db' "$state")|g" \
  -e "s|DALI_RELEASE_API_IMAGE|$(jq -r '.images.api' "$state")|g" \
  -e "s|DALI_RELEASE_REDIS_IMAGE|$(jq -r '.images.redis' "$state")|g" \
  -e 's|127.0.0.1:18482:8080|192.0.2.10:18492:8080|' deploy/truenas/compose.yaml > "$yaml"
cp "$yaml" "$work/before.yaml"
cat > "$work/bin/curl" <<'MOCK'
#!/bin/sh
case "$4" in
  https://api.github.com/*)
    printf '%s\n' '[{"tag_name":"dev-6-000000000000","prerelease":true,"draft":false},{"tag_name":"dev-5-000000000000","prerelease":true,"draft":false}]' ;;
  https://github.com/*/dev-6-000000000000/dali-dev.json) cp "$TEST_RELEASE_DIR/latest.json" "$6" ;;
  *) exit 1 ;;
esac
MOCK
cat > "$work/bin/midclt" <<'MOCK'
#!/bin/sh
[ "$1 $2 $3 $4" = 'call -job app.update dali-dev' ]
printf '%s' "$5" | jq -er '.custom_compose_config_string' > "$TEST_RELEASE_DIR/middleware.yaml"
[ ! -f "$TEST_RELEASE_DIR/fail" ]
MOCK
chmod +x "$work/bin/curl" "$work/bin/midclt"
touch "$work/fail"
if sh deploy/truenas/dali-dev.sh update "$work/config" dali-dev; then exit 1; fi
cmp "$yaml" "$work/before.yaml"
jq -e '.run == 5' "$state" >/dev/null
rm "$work/fail"
sh deploy/truenas/dali-dev.sh update "$work/config" dali-dev
jq -e '.run == 6' "$state" >/dev/null
grep -Fq '192.0.2.10:18492:8080' "$yaml"
grep -Fq 'source: /mnt/tank/apps/dali-dev/postgres' "$yaml"
grep -Fq "$(jq -r '.images.api' "$state")" "$yaml"
rm "$work/middleware.yaml"
sh deploy/truenas/dali-dev.sh update "$work/config" dali-dev
test ! -e "$work/middleware.yaml"
printf '%s\n' 'TrueNAS updater preserved storage and port settings and handled a failed update and retry.'
