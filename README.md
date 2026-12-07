# Online Application for Leave

DHSUD Region 10. Staff file CSC Form No. 6 (Application for Leave, Revised 2020) online, print it, and follow it
through the three signatories.

This is the full-stack rebuild of the Google Apps Script pilot
([LeaveApplication_Page](https://github.com/axiom1019/LeaveApplication_Page)): React + Express + PostgreSQL,
all in TypeScript. It follows the same layout as
[dhsud-document-routing](https://github.com/axiom1019/dhsud-document-routing) so the two can be joined later.

Start with **[docs/README.md](docs/README.md)**, the one-page map of the repo.

## Going live

The full checklist, in order, is [docs/go-live.md](docs/go-live.md). Below are the two longest parts: setting up
the server, and moving the data over from the GAS app. Email and Drive go through the Apps Script relay
([gas-relay/README.md](gas-relay/README.md)); the server refuses to start without real email.

### A. Choose and set up the server

|                    | Office PC                                     | Rented private server (VPS)                     |
| ------------------ | --------------------------------------------- | ----------------------------------------------- |
| Cost               | Free (the office's own machine)               | About ₱300–₱600 a month                         |
| Reached from       | The office network only                       | Anywhere on the internet                        |
| Address            | A fixed office IP or name, e.g. `leave.local` | A domain, e.g. `leave.region10.dhsud.gov.ph`    |
| HTTPS              | `deploy/Caddyfile.local` (trust it once)      | `deploy/Caddyfile.vps` (free certificate, auto) |
| Who looks after it | Someone at the office keeps it on             | The provider keeps it on                        |

Either way it needs Docker with Docker Compose, about 2 GB of memory, ports 80 and 443 free, and to stay on.

1. **Copy the project onto the server.**

   ```bash
   git clone https://github.com/axiom1019/leave-application-module.git leave && cd leave
   ```

   _Why do this:_ the server builds the app from this code.

2. **Set up the Apps Script relay** with [gas-relay/README.md](gas-relay/README.md) (on your Mac, as region10).
   _Why do this:_ it sends the emails and keeps the PDFs and signatures in region10's Drive, without Google
   Cloud (blocked for office accounts). It gives you the relay address and a secret for the next step.

3. **Make the settings file.** `cp .env.example .env`, then fill in at least:

   ```bash
   SITE_ADDRESS=leave.region10.dhsud.gov.ph          # what people type, no https://
   POSTGRES_PASSWORD=<long random password>
   ADMIN_EMAILS="Full Name <their.address@example.com>"
   MAIL_PROVIDER=apps_script
   STORAGE_PROVIDER=apps_script
   APPS_SCRIPT_RELAY_URL=https://script.google.com/macros/s/<deployment id>/exec
   APPS_SCRIPT_RELAY_SECRET_FILE=/app/secrets/relay-secret
   SECRETS_DIR=./secrets
   CADDYFILE=./deploy/Caddyfile.vps                  # leave out on an office PC
   ```

   Put the relay secret in `secrets/relay-secret` (one line).
   _Why do this:_ the database starts empty, so `ADMIN_EMAILS` is who can sign in first. Real addresses and
   secrets go only in `.env` and `secrets/` on the server, never in Git: this repository is public. The relay
   keeps files in the office Google Drive, as the approved privacy notice says. (If IT later allows Google
   Cloud, the optional Google sign-in button and other settings are in [docs/google-setup.md](docs/google-setup.md).)

4. **Start it.**

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env up -d --build
   docker compose -f docker-compose.prod.yml ps
   ```

   _Why do this:_ it starts the database, the API and the website with HTTPS. The API sets up the database
   tables by itself when it starts. Wait until `api` says `healthy`, then open `https://<SITE_ADDRESS>`.

5. **Point a name at the server.** On a VPS, add a DNS "A" record for the domain pointing to the server's IP.
   On an office PC, ask IT for a fixed IP and a name on the office network.
   _Why do this:_ Caddy can only get the HTTPS certificate once the name reaches the server.

6. **(Only with Google sign-in) add the address to Google.** In the Google Cloud Console, open the "Leave app web" OAuth client and add
   `https://<SITE_ADDRESS>` under _Authorised JavaScript origins_.
   _Why do this:_ otherwise the "Sign in with Google" button refuses to work on the new address.

7. **Turn on the nightly backup.** Follow "Backups" in [docs/deploy.md](docs/deploy.md), then
   `./scripts/schedule-backup.sh install`.
   _Why do this:_ a broken disk would otherwise lose every leave record.

Details, ports and troubleshooting: [docs/deploy.md](docs/deploy.md).

### B. Move the data from the GAS app

1. **Export from GAS.** Open the GAS app from the landing page (the link is
   `https://script.google.com/a/macros/dhsud.gov.ph/s/<deployment id>/exec`; never use the plain
   `/macros/s/` link, which breaks for anyone signed in to several Google accounts). Sign in as admin, go to
   **Setup → Settings**, scroll down and click **Export data**.
   _Why do this:_ it puts everyone's records, credits, applications and signatures into one file.
2. **Download the file.** It is saved in the private Drive folder "Online Application for Leave - Data exports
   (restricted)" as `leave-app-export-production-<date>.json`.
   _Why do this:_ the server needs a copy. Keep it private: it holds personal data. Delete your copy after step 5.
3. **Copy it to the server, outside the project folder.**

   ```bash
   scp leave-app-export-production-<date>.json <user>@<server>:~/gas-export.json
   ```

   _Why do this:_ outside the folder, it can never be committed to Git by mistake.

4. **Import it.** On the server, in the project folder:

   ```bash
   docker compose -f docker-compose.prod.yml cp ~/gas-export.json api:/tmp/gas-export.json
   docker compose -f docker-compose.prod.yml exec api npm run import:gas /tmp/gas-export.json
   ```

   _Why do this:_ it loads everything in one go. If anything fails, nothing is saved, and running it again is
   safe (rows are matched, not doubled).

5. **Check the counts.** The import prints how many rows went into each table and lists every skipped row with
   the reason. Compare with the number of rows in each GAS sheet tab. Fix any skipped row in the GAS sheet,
   export again and import again. Then delete `~/gas-export.json` from the server.
   _Why do this:_ a skipped person or application would otherwise go missing quietly.
6. **Add what GAS did not have.** As admin: **Import staff** with the staff CSV (kept outside the repository),
   then under **People** give the roles (HR, Supervising AO, CAO, Regional Director, Division Chiefs), under
   **Setup → Divisions** set each division's chief, and under **Setup → OIC Regional Director** name the OIC
   when the RD is away (Division Chiefs only).
   _Why do this:_ the development database is not copied to the server, and the CSV with real addresses is
   deliberately not in Git. Skip what the import already brought over.
7. **Test one real leave.** One staff member files, every signatory signs, HR files it, and the PDF prints.
   _Why do this:_ it proves sign-in, email, the signing order, the PDF and Drive all work on the server.
8. **Turn off the GAS app.** In the Apps Script editor: **Deploy → Manage deployments → Archive** the
   production deployment, and point the landing page's leave link to the new address.
   _Why do this:_ two live apps would split the records. Keep the GAS spreadsheet as the archive.

More on the import (how rows are matched, why a row is skipped): [docs/migrate-from-gas.md](docs/migrate-from-gas.md).
