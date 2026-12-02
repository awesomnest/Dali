# DALI dev on TrueNAS SCALE

Use this channel for a test instance on TrueNAS SCALE 25.10 or later (x86-64, Docker Apps enabled). Use synthetic data. The dev channel follows `main`, including database migrations, and can restart your instance during an update.

## Release pipeline

Every push to `main`, including a merge, runs the normal CI checks. When they pass, GitHub Actions publishes one prerelease for that run. It pushes the database and bundled web/API images to GHCR, then publishes `dali-dev.json` and `dali-truenas.yaml`. Both files pin all three images by digest. The updater chooses the highest completed build number, including when releases finish out of order.

The first release is available after this workflow is merged and passes in `main`. For anonymous pulls on your NAS, the `dali-db` and `dali-api` packages must be public. Check that the packages are linked to `awesomnest/Dali` and grant this repository Actions write access if your organization requires it. For private images, configure GHCR credentials with package read permission in TrueNAS Apps before installing. The release manifest itself is public.

## Install on your NAS

1. In TrueNAS, enable **Apps** and choose the Apps pool. Create a dataset for the updater and its configuration, for example `/mnt/tank/apps/dali-dev`. Give write access only to root. Keep the same app name and Apps pool during updates so the database and Redis volumes remain attached.
2. In a root shell on TrueNAS, save `dali-dev.py` and `compose.yaml` from this directory next to each other. Review the files before running them. Replace the dataset path and LAN IP in this example. You can choose a different unused published port with `--port`.

   ```sh
   cd /mnt/tank/apps/dali-dev
   base=https://raw.githubusercontent.com/awesomnest/Dali/main/deploy/truenas
   curl -fSLO "$base/dali-dev.py"
   curl -fSLO "$base/compose.yaml"
   python3 dali-dev.py init ./config --bind 192.168.1.20
   python3 dali-dev.py install ./config
   ```

   `init` generates and saves distinct database, Redis, and encryption secrets in root-only files. Back them up alongside the database. The custom app appears as `dali-dev` in **Apps → Installed**. Visit `http://192.168.1.20:8080/api/ready` with your NAS address and configured port. The bundled web/API service is the only service with a published port.
3. Bootstrap the first admin once from the same directory while the app is running. Replace the example email. Enter a unique password of at least 12 characters with terminal echo off, press Enter, then Ctrl-D.

   ```sh
   (stty -echo; trap 'stty echo' EXIT HUP INT TERM; \
     docker compose -p ix-dali-dev -f config/installed.yaml run --rm --no-deps -T \
       -e BOOTSTRAP_ADMIN_EMAIL=admin@example.invalid migrate \
       npm run bootstrap --workspace @dali/api)
   ```

   With a custom app name, use `ix-<your-app-name>` as the Compose project. Then open the app URL and sign in.

For **Install via YAML** instead, run `init` as above and then `python3 dali-dev.py yaml ./config` to render the current release using your settings. Paste the output into TrueNAS and install it as `dali-dev`. Save the exact YAML as `config/installed.yaml` for the bootstrap command. Once the app is ready, save that release's `dali-dev.json` as `config/installed.json` to enroll it in updates.

On plain LAN HTTP, browsers can accept the test instance's cookies. Browsers that require a secure context for Web Locks will ask you to sign in again after the access session expires. When you put Cloudflare Tunnel in front of DALI, set the tunnel origin to `http://<nas-lan-ip>:8080` (or your configured port). Set `COOKIE_SECURE=true` in `config/api.env` and redeploy before making the app available externally. Use the Cloudflare HTTPS URL to sign in once Secure cookies are enabled.

If you installed an earlier TrueNAS release with nginx, replace the local `dali-dev.py` and `compose.yaml` with both files from this release before running `update`. Keep `config/` and the existing app name. If your old external port was 8443, the updated app stays on that port and uses `http://`. Your stored credentials and named volumes carry over.

## Follow dev releases

Test the updater once in a root shell:

```sh
python3 /mnt/tank/apps/dali-dev/dali-dev.py update /mnt/tank/apps/dali-dev/config
```

In **System Settings → Advanced → Cron Jobs**, add the same command with absolute paths and run it as **root**. Use **Custom** with `*/15` in the minute field and `*` in the other fields to check every 15 minutes. Keep stderr visible for errors. The NAS needs outbound access to GitHub and the container registries to discover and pull releases. The app itself keeps working with the last installed images when those services are unreachable.

When a newer build is available, the updater renders a new Compose YAML from the local template, updates the same TrueNAS app through `app.update`, and records the result in `config/installed.yaml` and `config/installed.json`. A run with the same or older build number leaves the app alone. The local template supplies service configuration while releases supply image digests, so review any service or storage changes in the newly attached `dali-truenas.yaml` before adopting them locally.

Disable the cron job before troubleshooting or restoring a backup. If an update fails, inspect the TrueNAS Apps and job logs before retrying. Keep database and secret backups, particularly before testing schema changes. Rolling back containers alone cannot undo a database migration. See [deployment and recovery](../README.md).
