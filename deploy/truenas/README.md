# DALI dev on TrueNAS SCALE

Use this channel for a test instance on TrueNAS SCALE 25.10 or later (x86-64, Docker Apps enabled). Use synthetic data. Dev releases follow `main` and can restart your test instance when applied.

## Install via YAML

1. Enable **Apps** and choose the Apps pool. Under one parent dataset, such as `/mnt/tank/apps/dali-dev`, create **`postgres`** and **`redis`** child datasets. Give PostgreSQL and Redis write access to their own datasets. The Alpine images use `70:70` for PostgreSQL and `999:1000` for Redis. Keep the parent and `config/` writable only by trusted administrators. If you already installed a prerelease with Docker named volumes, keep its existing volume definitions until you have backed up and restored its data into the new datasets.
2. Download `dali-truenas.yaml` and `dali-dev.sh` from the [latest dev prerelease](https://github.com/awesomnest/Dali/releases). The YAML already pins the released images. You can reuse the four env files from an earlier DALI setup, create them yourself, or generate them with the shell helper. On a fresh setup, set the dataset ownership and generate the files from the parent dataset as root:

   ```sh
   cd /mnt/tank/apps/dali-dev
   chown 70:70 postgres
   chown 999:1000 redis
   sh dali-dev.sh init ./config
   ```

   The helper creates `db.env`, `redis.env`, `migrate.env` and `api.env` under `config/`. Back up these files alongside the database. If you prepare the files yourself, use separate random passwords and keep the values in the connection URLs consistent with the server settings.

   | File | Settings |
   |---|---|
   | `db.env` | `POSTGRES_USER=postgres`, `POSTGRES_DB=dali`, `POSTGRES_PASSWORD`, `DALI_MIGRATOR_PASSWORD`, `DALI_RUNTIME_PASSWORD` |
   | `redis.env` | `REDIS_PASSWORD` |
   | `migrate.env` | `DATABASE_URL=postgresql://dali_migrator:<migrator-password>@db:5432/dali` |
   | `api.env` | `DATABASE_URL=postgresql://dali_runtime:<runtime-password>@db:5432/dali`, `REDIS_URL=redis://:<redis-password>@redis:6379`, `PRIVACY_ENCRYPTION_KEY` from `openssl rand -base64 32`, `DALI_CLAIM_CODE` from `openssl rand -hex 16` for browser setup |
3. Edit `dali-truenas.yaml`. Replace `/mnt/tank/apps/dali-dev` with your parent dataset path. In the published port and `x-portals` settings, replace `127.0.0.1` with your NAS LAN IP. Leave the loopback address in the container health check. The default published port is **18482**, separate from the TrueNAS management UI and MONET's **18480**. If 18482 is in use, choose a free port and change both places.
4. Open **Apps → Discover → Install via YAML**, name the app `dali-dev`, and paste the edited YAML. Save the exact YAML as `config/installed.yaml` for account recovery and optional updates. Open the **Web UI** portal, or check `http://<nas-ip>:18482/api/ready`.
5. Open **Claim this server** in the Web UI. Enter the setup code saved in `config/api.env`, then choose your administrator email and a password of at least 12 characters. You can read the code in the TrueNAS root shell:

   ```sh
   sed -n 's/^DALI_CLAIM_CODE=//p' config/api.env
   ```

   Keep the code private. Once an account exists, the claim page is disabled and the app opens its normal sign-in form. If you are upgrading an unclaimed installation with existing env files, add `DALI_CLAIM_CODE` to `config/api.env` using `openssl rand -hex 16` and redeploy. Keep the existing database credentials.

## Recover an existing administrator login

A claimed installation keeps its existing email and password when it upgrades. To find the administrator email from the NAS, run the following read-only query:

```sh
db=$(docker ps -q --filter label=com.docker.compose.project=ix-dali-dev \
  --filter label=com.docker.compose.service=db)
docker exec -u postgres "$db" psql -d dali -Atc "SELECT email FROM users WHERE role='ADMIN';"
```

If you need to change that account's password, use the upgraded image and run the host-side recovery command. Use the existing email and your saved YAML. Enter the new password, press Enter, then Ctrl-D. The command keeps the account and revokes existing sessions.

```sh
(stty -echo; trap 'stty echo' EXIT HUP INT TERM; \
  docker compose -p ix-dali-dev -f config/installed.yaml run --rm --no-deps -T \
    -e BOOTSTRAP_ADMIN_EMAIL=admin@example.invalid migrate \
    npm run bootstrap --workspace @dali/api -- --reset)
```

With a different app name, use `ix-<your-app-name>` as the Compose project.

The dev image serves the web UI and API directly over HTTP. Browsers that require a secure context for Web Locks may ask you to sign in again when the access session expires. When you add Cloudflare Tunnel, use `http://<nas-ip>:18482` (or your chosen port) as the origin. Set `COOKIE_SECURE=true` in `config/api.env` and redeploy before making the app available externally. Use the Cloudflare HTTPS URL to sign in with Secure cookies.

## Follow dev releases

Every update to `main` that passes CI publishes a prerelease with the database, bundled web/API, and Redis digests in `dali-truenas.yaml` and `dali-dev.json`. For private GHCR packages, configure registry credentials with package read permission in TrueNAS Apps.

To update manually, download the new YAML, carry over the same dataset paths, app name, port, and env files, then use **Apps → Installed → Edit**. Wait for the migration job and check readiness before signing in. Keep `config/installed.yaml` in sync with what you pasted.

For automatic updates, save that release's `dali-dev.json` alongside `config/installed.yaml` as `config/installed.json`. In **System Settings → Advanced → Cron Jobs**, schedule the following command as root every 15 minutes. It uses `curl`, `jq`, `flock` and TrueNAS `midclt`.

```sh
sh /mnt/tank/apps/dali-dev/dali-dev.sh update /mnt/tank/apps/dali-dev/config dali-dev
```

The job changes only the image references and applies the YAML to the same Custom App. Keep the saved YAML current after manual edits. Review new release YAML for service or storage changes and apply those manually. Disable any cron job from the earlier Python updater before using this one. Back up your datasets and secrets before testing schema changes. See [deployment and recovery](../README.md).
