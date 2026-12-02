# Deployment and recovery

DALI E0.1 is a foundation, not a finished household application. Use TLS for real data. Docker Compose v2 (2.24.4 or newer for `!override`) and prebuilt images are needed on the target. Build/pull images on a connected build machine; startup from those images needs no internet, MONET or AI. The API and data services run on an internal network. Only the proxy also joins a frontend network and binds a host port. API and proxy containers run as non-root; the PostgreSQL image uses a root entrypoint to initialize storage and drops privileges, and Redis runs as UID 999.

## Install

1. Copy `.env.example` to `.env` and set unique long random secrets. The Compose values include raw database/Redis passwords and URL-encoded counterparts in the URLs; they must match. Do not commit the file. Generate `PRIVACY_ENCRYPTION_KEY` with `openssl rand -base64 32`; store it securely outside the database and retain it with protected backups. Losing or changing this key makes stored integration credentials unreadable. The database init script only runs on an empty volume. Do not use the example passwords.
2. Build and fetch images: `docker compose build --pull && docker compose pull redis`. Start: `docker compose up -d`. Prisma 7 applies the initial SQL baseline as `dali_migrator` before the API starts. The API connects through `pg` as `dali_runtime`, which has no schema creation privileges. Visit `http://127.0.0.1:8080/` for local development. `http://127.0.0.1:8080/api/ready` tests PostgreSQL and Redis; `/api/health` is liveness and `/api/docs` is OpenAPI.
3. To claim the server in a browser, set `DALI_CLAIM_CODE` in `.env` to the output of `openssl rand -hex 16` before startup. Use that code on **Claim this server** and choose the first administrator email and password. If you leave browser claiming disabled, create the initial admin once from a private terminal, replacing the email with the operator's address. The following subshell disables terminal echo and restores it on exit; after typing a password of at least 12 characters, press Enter, then Ctrl-D to send EOF. The command produces no password prompt:

   ```sh
   (stty -echo; trap 'stty echo' EXIT HUP INT TERM; docker compose run --rm -T -e BOOTSTRAP_ADMIN_EMAIL=admin@example.invalid migrate sh -c 'npm run bootstrap --workspace @dali/api')
   ```

   Never place a password in shell history or an environment file. A retry for the same email preserves the existing credential; a different email is refused. The claim locks after the first account is created. For an existing administrator who has lost their password, use the same host command with `-- --reset` appended to `npm run bootstrap --workspace @dali/api`. It requires the existing email and revokes the administrator’s sessions.

For HTTPS, place a trusted `fullchain.pem` and `privkey.pem` in a directory readable by the proxy's unprivileged user, set absolute `TLS_CERT_DIR` in `.env`, and run `docker compose -f compose.yaml -f compose.https.yaml up -d`. Port 443 is then exposed; the HTTP local binding is replaced. Protect the private key with host permissions and use a certificate valid for your hostname. Configure external DNS and renewal independently. HTTPS is required for real household data.

## Upgrade

Back up PostgreSQL and Redis volumes before upgrading. Build/pull the new images while online, then `docker compose up -d --build` (add `-f compose.https.yaml` to both commands when using HTTPS). Compose runs the new migrations before the API starts. Verify `/api/ready` and `/api/health`, inspect logs without exposing secrets, and keep the previous image and backup until validation completes. Do not downgrade a migrated database without restoring its matching backup.

## Recovery

Stop application writers before taking a consistent database backup. Example: `docker compose exec -T db pg_dump -U postgres -d dali -Fc > dali.dump`; store the dump and credentials securely outside the host. Back up Redis persistence separately if jobs need recovery. To restore, stop API and migration services, provision a clean database volume, and restore the matching dump with `pg_restore` as a database administrator, then start Compose and verify readiness. Test restoration on an isolated host. Restore the matching privacy encryption key along with the database; it is not included in the database dump. Database and Redis volumes contain private household data; protect them and do not delete them during routine upgrades. Restore from a known-good backup after a failed migration, rather than editing migration history. Rotate compromised credentials deliberately in the services and database; changing `.env` alone does not change initialized PostgreSQL roles.

## Proxy trust and session lifetime

Compose enables `TRUST_PROXY=true` for exactly one trusted nginx hop. nginx replaces the forwarded client address; never expose the API port directly to untrusted clients when this setting is enabled. Custom deployments should leave it unset unless they enforce the same boundary. An additional reverse proxy requires a reviewed trust configuration; otherwise clients can share a rate limit. Login throttling uses both client IP and an IP/account pair, so it remains vulnerable to distributed guessing and shared-IP denial of service.

Access cookies expire after 15 minutes. A separate HttpOnly refresh cookie rotates when the browser next needs access, with seven days of inactivity and a 30-day absolute limit; signing out revokes its family. Reuse of a rotated refresh token revokes that family. Browsers must support the Web Locks API for automatic renewal; otherwise users sign in again after access expires. Stolen current tokens remain usable until expiry or revocation. The HTTPS proxy sends HSTS for one year; deploy it only on a hostname that is ready to remain HTTPS.
