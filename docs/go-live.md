# Going live: the checklist

Do these in order. Each step says why it comes where it does. Steps marked **(Ace)** need the office's
accounts or a decision; nobody else can do them.

1. **Set up the Apps Script relay (Ace).** Follow [gas-relay/README.md](../gas-relay/README.md), as region10.
   _Why:_ production refuses to start without real email. The relay sends sign-in codes and "waiting for your
   signature" emails from region10 and keeps the PDFs and specimen signatures in region10's Drive, with no
   Google Cloud project (blocked for office accounts).
2. **(Optional) Google Cloud, only if IT allows it.** [google-setup.md](google-setup.md) adds the "Sign in with
   Google" button. Without it, everyone signs in with an emailed code.
3. **The DPO's approval of the privacy notice: done (2026-12-07).** The approved wording is in
   `packages/shared/src/privacy.ts`; [privacy-notice-draft.md](privacy-notice-draft.md) is the record.
   _Why:_ the old notice said the records are in Google Workspace, which is no longer true.
   **201 files: not approved yet.** The approved notice covers leave only. Before anyone's real 201 file goes in, the
   DPO approves [privacy-notice-201-draft.md](privacy-notice-201-draft.md), including who can open a file.
4. **Choose the server and its address (Ace).** An always-on office PC or a rented private server (VPS).
   _Why:_ everything after this runs on that machine, and the address goes into `.env` (`SITE_ADDRESS`).
5. **Deploy with [deploy.md](deploy.md).** Copy the project, fill in `.env`, then
   `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`. Turn on the nightly backup.
   _Why:_ this starts the database, the API and the website with HTTPS. The database starts empty.
6. **Set `ADMIN_EMAILS` in the server's `.env` before the first start.** For example
   `ADMIN_EMAILS="Full Name <their.address@example.com>"` (see `.env.example`).
   _Why:_ the database starts empty, so nobody could sign in. On start the API registers these people as
   administrator and HR. Real addresses go only in `.env`, never in Git (the repository is public).
7. **Merge the GAS "Export data" change and push it to Apps Script (Ace).** Merge pull request
   [axiom1019/LeaveApplication_Page#2](https://github.com/axiom1019/LeaveApplication_Page/pull/2), then `clasp push`.
   _Why:_ the GAS app needs the "Export data" button before its data can come over.
8. **Export from GAS and import on the server.** In the GAS app (as admin) click Export data, copy the file to the
   server, then run `npm run import:gas <file>` inside the API container ([migrate-from-gas.md](migrate-from-gas.md)).
   _Why:_ this brings over everyone's records, leave credits, applications and signatures from the pilot.
9. **Import the staff and set the signatories again on the server.** Use Import staff with the staff CSV (kept
   outside the repository), then under People give the roles (HR, Supervising AO, CAO, Regional Director,
   Division Chiefs) and under Setup → Divisions set each division's chief.
   _Why:_ the database on the development computer is not copied to the server, and the CSV with real
   addresses is deliberately not in Git. Skip what step 8 already brought over.
10. **Name the OIC Regional Director when the RD will be away.** Setup → OIC Regional Director. Only Division
    Chiefs can be chosen.
    _Why:_ without one, approvals wait while the RD is away.
11. **Test the first real leave.** One staff member files, every signatory signs (including the CAO step), HR
    files it, and the PDF prints correctly.
    _Why:_ it proves sign-in, email, the signing order, the PDF and storage all work on the real server.
12. **Turn off the GAS app (Ace).** Once the first real leave has gone through, stop the GAS deployment (or make
    it read-only) and tell staff the new address.
    _Why:_ two live apps would split the records. Keep the GAS spreadsheet as an archive.
