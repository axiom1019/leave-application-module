# Leave app relay (Apps Script)

A small Apps Script web app that runs **as the region10 account**. The leave app's server calls it to:

- send email (sign-in codes, "waiting for your signature") from region10, and
- save and read the form PDFs and specimen signatures in region10's Google Drive.

It replaces the Google Cloud setup (OAuth client, Gmail API, Drive token) when the dhsud.gov.ph admin
blocks Google Cloud for office accounts. Apps Script itself is allowed: the GAS leave app already runs on it.
The approved privacy notice stays true: the files still go to a private folder of the office Google Drive.

## How it is kept safe

- Every request is signed with a shared secret (HMAC-SHA256 over the time and the request). Without the
  secret the relay does nothing, even though its address needs no Google sign-in.
- It refuses requests more than 5 minutes old and any request it has already handled.
- It sends to one address at a time, plain text only, and saves only PDF, PNG and JPEG files up to 10 MB.
- It hands out only files in its own three folders (and the GAS app's folders, if you list them).
- The secret lives only in the relay's Script Properties and in the server's `secrets/` folder, never in Git.
- Its log says only which action ran and whether it worked.

## Set it up (once)

Do this on your Mac, in this folder, with clasp signed in **as region10@dhsud.gov.ph**.

1. **Check the account.**

   ```bash
   cd gas-relay
   clasp show-authorized-user
   ```

   _Why do this:_ the relay runs as whoever creates and deploys it. It must be region10, so email comes from
   region10 and the files live in region10's Drive. If it shows another account, run `clasp logout` then
   `clasp login` and choose region10.

2. **Create the Apps Script project.**

   ```bash
   clasp create-script --type standalone --title "Online Application for Leave - relay" --rootDir src
   ```

   Then put the relay's own settings file back (clasp replaces it with Google's default):

   ```bash
   git checkout -- src/appsscript.json
   ```

   _Why do this:_ it makes an empty Apps Script project owned by region10 and writes `.clasp.json` here
   (git ignores it). The settings file says the relay is a web app that runs as region10 and may be called
   without a Google sign-in; Google's default leaves that out, and the server would get a sign-in page.

3. **Upload the code and deploy it.**

   ```bash
   clasp push --force
   clasp create-deployment -d "relay"
   ```

   _Why do this:_ `push` uploads `src/`; `create-deployment` makes the web app and prints
   `Deployed <deployment id> @1`. Keep that id.

4. **Run `setup` once and allow it.** Open the project (`clasp open-script`), pick **setup** in the function
   list and click **Run**. Google asks for permission to send email and use Drive: choose region10 and allow.
   _Why do this:_ it creates the three private Drive folders, and Google needs region10's permission once
   before the web app may send email or touch Drive.

5. **Make the shared secret.** In Terminal:

   ```bash
   openssl rand -hex 32
   ```

   Copy the result. In the Apps Script editor, open **Project Settings** (the gear) → **Script properties** →
   **Add script property**: name `RELAY_SECRET`, value the text you copied. Save.
   _Why do this:_ it is the key that proves a request comes from the leave app's server. Never paste it in
   chat or commit it.

   **Already set up before 201 files were added (December 2026)?** Push the new code, update the deployment to
   it, and run `setup` again. It keeps the old folders and adds the one for 201 files.

6. **(If you import from the GAS app.)** Add a script property `READ_FOLDER_IDS` with the ids of the GAS app's
   two private folders (form PDFs and specimen signatures), separated by a comma. A folder's id is the last
   part of its address in Drive: `https://drive.google.com/drive/folders/<folder id>`.
   _Why do this:_ the imported applications point to PDFs and signatures in those folders; the relay only
   hands out files from folders it is told about.

7. **Give the server the address and the secret.** On the server, save the secret in
   `secrets/relay-secret` (one line, nothing else), then in `.env`:

   ```bash
   MAIL_PROVIDER=apps_script
   STORAGE_PROVIDER=apps_script
   APPS_SCRIPT_RELAY_URL=https://script.google.com/macros/s/<deployment id>/exec
   APPS_SCRIPT_RELAY_SECRET_FILE=/app/secrets/relay-secret
   SECRETS_DIR=./secrets
   ```

   _Why do this:_ the server signs each request with the secret and sends it to this address.

The server uses the plain `/macros/s/<id>/exec` address. That is right for a server: it has no browser and no
Google accounts, so the `/u/1/` problem cannot happen. People opening GAS links in a browser should keep using
the `script.google.com/a/macros/dhsud.gov.ph/s/<id>/exec` form.

## Check it

From the project folder (on your Mac or, inside the API container, on the server):

```bash
npm run relay:check -- your.address@example.com
```

It prints `PASS` or `FAIL` for three things: the relay accepts this server's signature, a test email goes to
that address from region10, and a tiny test PDF is saved in "Online Application for Leave (server) - Form
PDFs (restricted)" in region10's Drive and read back. Leave out the address to skip the email. The secret
is never printed. You can delete the test emails and the `relay-test.pdf` files afterwards.

Opening the relay's address in a browser shows `{"ok":true,"app":"leave-relay"}` when it is deployed
correctly (a Google sign-in page means the settings file was not restored in step 2).

## Updating the relay later

```bash
cd gas-relay
clasp push --force
clasp create-deployment -i <deployment id> -d "relay update"
```

Passing `-i` keeps the same deployment, so the address in `.env` never changes.

## Limits

Google Workspace allows about 1,500 emails a day from Apps Script, far more than the office needs. A single
request can take up to about 30 seconds; the server waits 30 seconds and tries once more if the relay
cannot be reached.
