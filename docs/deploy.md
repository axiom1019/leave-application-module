# Running it on a server

This guide puts the Online Application for Leave on a server with Docker: the database, the API and the
website, behind HTTPS. It is modeled on document-routing's production setup. Nothing here has been deployed
yet; the images were built and started once on a laptop to prove they work (see "What was checked").

## What runs

| Container | Built from              | What it does                                                                    |
| --------- | ----------------------- | ------------------------------------------------------------------------------- |
| `db`      | `postgres:17-alpine`    | The database. No port is opened to the outside; only the API reaches it.        |
| `api`     | `deploy/api.Dockerfile` | The API on port 5100 inside Docker. Applies database migrations when it starts. |
| `web`     | `deploy/web.Dockerfile` | Caddy: serves the website, does HTTPS, and forwards `/api/...` to the API.      |

The API image holds Chromium, so it can make the PDF of each form (`PDF_CHROMIUM_PATH=/usr/bin/chromium`).
Saved files (form PDFs, specimen signatures) go to the `storage/` folder next to the project, which the API
container uses as `/app/storage`.

## 1. Before you start

- A server (or an always-on PC) with Docker and Docker Compose.
- An address people will type, for example `leave.region10.dhsud.gov.ph`, or the server's name on the
  office network.
- The project copied onto the server (`git clone`).
- The Google client id and the region10 Gmail / Drive token (see [google-setup.md](google-setup.md)).
  Production refuses `MAIL_PROVIDER=log`, so sign-in codes need Gmail set up first.

## 2. The `.env` file

Copy `.env.example` to `.env` and fill it in as for development, then add or change:

```bash
# The address people type (no https://)
SITE_ADDRESS=leave.region10.dhsud.gov.ph
# A long random database password (it is also used inside the API's DATABASE_URL automatically)
POSTGRES_PASSWORD=<long random password>
# Email for real
MAIL_PROVIDER=gmail_api
GMAIL_SENDER="DHSUD Region 10 Leave <region10@dhsud.gov.ph>"
# The Google token files go in a secrets/ folder next to the project (git ignores it):
SECRETS_DIR=./secrets
GMAIL_CREDENTIALS_FILE=/app/secrets/gmail-token.json
# The administrator(s), registered on the first start so someone can sign in (ADMIN and HR roles)
ADMIN_EMAILS="Full Name <their.address@example.com>"
# Optional: Caddyfile.vps for a public domain (the default, Caddyfile.local, is for the office network)
CADDYFILE=./deploy/Caddyfile.vps
```

You do not need to change `DATABASE_URL`, `FRONTEND_URL`, `APP_URL`, `HOST`, `PORT`, `TRUST_PROXY`,
`STORAGE_DIR` or `PDF_CHROMIUM_PATH`: `docker-compose.prod.yml` sets the production values itself.

On Linux, let the API's user (id 1000) write the storage folder once:

```bash
mkdir -p storage && sudo chown 1000:1000 storage
```

## 3. Start it

```bash
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

Check it:

```bash
docker compose -f docker-compose.prod.yml ps
```

`api` should say `healthy` after about a minute. Then open `https://<SITE_ADDRESS>`.

## 4. Which Caddyfile

| File                     | When                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `deploy/Caddyfile.local` | Office network only. Caddy makes its own certificate; each computer must trust Caddy's root certificate once (below). |
| `deploy/Caddyfile.vps`   | A public domain. Caddy gets a free trusted certificate by itself. Ports 80 and 443 must be open to the internet.      |

To trust the local certificate on a computer, copy it out of the container and install it as a trusted root:

```bash
docker compose -f docker-compose.prod.yml cp web:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
```

If ports 80 and 443 are already used on the server (for example by document-routing), set other ports in
`.env` with `HTTP_PORT` and `HTTPS_PORT`, and add the port to `SITE_ADDRESS` (for example
`SITE_ADDRESS=leave.local:8443`).

## 5. The first data: import from the GAS app

The new app starts with an empty database and no accounts. Bring everything over from the GAS app once
(see [migrate-from-gas.md](migrate-from-gas.md) for how to make the export file):

```bash
docker compose -f docker-compose.prod.yml cp gas-export.json api:/tmp/gas-export.json
docker compose -f docker-compose.prod.yml exec api npm run import:gas /tmp/gas-export.json
```

The ADMIN and HR accounts from the GAS app can then sign in. Later imports can be done from the
"Import from GAS" page as ADMIN.

## 6. Updates

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

Database changes are applied by the API when it starts (`prisma migrate deploy`). Take a backup first.

## 7. Backups

`scripts/backup.sh` saves:

- the database (`db-<stamp>.sql.gz`)
- the saved files (`files-<stamp>.tar.gz`)
- with `--secrets`: `.env` and `secrets/`, as one encrypted file (`secrets-<stamp>.tar.gz.enc`)

| Command                                          | What it does                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `./scripts/backup.sh [folder] [--secrets]`       | One backup now (default folder `./backups`). Keeps 14 days (`KEEP_DAYS`).            |
| `./scripts/check-backup.sh <folder> <stamp>`     | Proves a backup is usable: restores the database into a throwaway one and counts it. |
| `./scripts/restore-test.sh <db-file>`            | Only the database part of the check.                                                 |
| `./scripts/restore.sh <folder> <stamp>`          | Puts a backup back into the LIVE system (asks you to type RESTORE).                  |
| `./scripts/schedule-backup.sh install`           | Turns on the nightly backup, Monday to Friday at 22:30 (macOS or Linux).             |
| `./scripts/schedule-backup.sh status` / `remove` | Shows whether it is on, or turns it off.                                             |

Set up the nightly backup once:

1. Copy `scripts/backup.conf.example` to `scripts/backup.conf`. Set `BACKUP_COPY_TO` to a folder on another
   disk or the NAS: a backup on the same disk is lost with that disk.
2. Save a passphrase of at least 12 characters in `~/.leave-backup-pass` and run
   `chmod 600 ~/.leave-backup-pass`. Keep the same passphrase in a password manager: without it the
   secrets file cannot be opened.
3. Run `./scripts/schedule-backup.sh install`.

Each night writes to `~/leave-backups/backup.log`. A bad night says `BACKUP FAILED` there.

### Restoring

1. Check the backup first: `./scripts/check-backup.sh ~/leave-backups <stamp>`.
2. Run `./scripts/restore.sh ~/leave-backups <stamp>` and type `RESTORE`. It stops the API, replaces the
   database, puts back `storage/` (the old folder is kept as `storage.before-<time>`), and starts the API.
3. If `.env` or the token files were lost too, open the secrets file:

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in secrets-<stamp>.tar.gz.enc | tar -xzf -
   ```

## What was checked (Phase 9)

On a laptop, without deploying anywhere:

- Both images build (`docker build -f deploy/api.Dockerfile .` and `-f deploy/web.Dockerfile .`).
- The whole stack started under another name on ports 8088/8443: the API applied the migrations, said
  `healthy`, `https://localhost:8443/api/health` answered through Caddy with database `ok`, the website and
  a deep link (`/hr/calendar`) loaded, and the security headers were present.
- Chromium inside the API image made a PDF.
- `backup.sh --secrets`, `check-backup.sh` and `restore.sh` ran against the development database and a
  throwaway database.
