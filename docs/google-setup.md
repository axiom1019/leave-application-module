# Google setup

> **Usually not needed.** If the dhsud.gov.ph admin blocks Google Cloud for office accounts, use the
> Apps Script relay instead: [gas-relay/README.md](../gas-relay/README.md) sends email and keeps files in
> region10's Drive with no Google Cloud project. Everything below is optional, for when IT allows Google Cloud
> (it also adds the "Sign in with Google" button; without it, staff sign in with an emailed code).

The app works on your own computer without any of this: the Google button stays hidden, and emailed codes
are written to the API's terminal (`MAIL_PROVIDER=log`). Do these steps when you want real Google sign-in or
real email.

All of it happens in the [Google Cloud Console](https://console.cloud.google.com/), signed in with the
office's Google Workspace account (region10). Use one Google Cloud project for the leave app.

## 1. Sign in with Google

**Why do this:** the "Sign in with Google" button needs an OAuth client id, and the API needs the same id to
check that a sign-in token was made for this app and not some other website.

1. **APIs & Services → OAuth consent screen.** User type: **Internal** (only dhsud.gov.ph accounts). App name:
   "Online Application for Leave". Support email: the region10 address. Save.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID.**
   - Application type: **Web application**. Name: "Leave app web".
   - **Authorised JavaScript origins:**
     - `http://localhost:5174` (your computer)
     - the office server's address once it exists, e.g. `https://leave.example.gov.ph` (Phase 9)
   - Authorised redirect URIs: leave empty (the button doesn't use redirects).
3. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). It is not a secret, but keep it in `.env`
   anyway so every setting lives in one place.
4. In `.env`, put the same value in both:

   ```
   GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
   VITE_GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
   ```

   `GOOGLE_CLIENT_ID` is read by the API, `VITE_GOOGLE_CLIENT_ID` by the website (only `VITE_` settings reach
   the browser).

5. Restart both (`npm run dev:api`, `npm run dev:web`). The login page now shows the Google button.

Only `@dhsud.gov.ph` accounts of active employees get in; everyone else uses an emailed code.

## 2. Sending email through Gmail (`MAIL_PROVIDER=gmail_api`)

> **Not tested yet.** The code is written (`apps/api/src/modules/notify/mail.gmail.ts`) but has never sent a
> real email. Try it on your computer with your own address before using it on the server.

**Why do this:** in production the sign-in codes must really be emailed. The API sends them from the region10
account using Gmail's API, with a refresh token so it never needs that account's password.

1. **APIs & Services → Library → Gmail API → Enable.**
2. **Credentials → Create credentials → OAuth client ID.** Type: **Web application**. Name: "Leave app mail".
   Authorised redirect URI: `https://developers.google.com/oauthplayground`.
3. Open the [OAuth Playground](https://developers.google.com/oauthplayground). Click the gear icon, tick
   **Use your own OAuth credentials**, and paste the client id and secret from step 2.
4. In step 1 of the Playground, enter the scope `https://www.googleapis.com/auth/gmail.send`, click
   **Authorize APIs**, and sign in **as the region10 account**.
5. In step 2, click **Exchange authorization code for tokens** and copy the **refresh token**.
6. In `.env`:

   ```
   MAIL_PROVIDER=gmail_api
   GMAIL_SENDER=DHSUD Region 10 Leave <region10@dhsud.gov.ph>
   GMAIL_CLIENT_ID=...
   GMAIL_CLIENT_SECRET=...
   GMAIL_REFRESH_TOKEN=...
   ```

   Or put `client_id`, `client_secret` and `refresh_token` in a JSON file inside `secrets/` (git ignores it)
   and set `GMAIL_CREDENTIALS_FILE=secrets/gmail.json` instead of the three values.

7. Restart the API and request a sign-in code for your own registered address. Check that it arrives.

The client secret and refresh token are real secrets: never commit them, never paste them in chat.

## 3. Saving files in Google Drive (`STORAGE_PROVIDER=google_drive`)

> **Not tested yet**, like Gmail above. `STORAGE_PROVIDER=local` (a folder on the server) works and is fine to
> start with on your own computer. On the server, Drive matches the approved privacy notice, which says the
> PDFs and specimen signatures are kept in the office Google Drive.

**Why do this:** the form PDFs and specimen signatures are saved in a private Drive folder of the region10
account, and the files imported from the GAS app already live in its Drive folders.

**Scope:** the app needs `https://www.googleapis.com/auth/drive`. The narrower `drive.file` scope is not
enough: it only reaches files the app itself made, so it can neither write into a folder you made by hand nor
open the GAS app's existing PDFs and signatures.

1. **APIs & Services → Library → Google Drive API → Enable** (same project as Gmail).
2. Make **one** token for both Gmail and Drive: in the [OAuth Playground](https://developers.google.com/oauthplayground)
   (set up as in section 2, steps 2–3), enter both scopes, separated by a space:

   ```
   https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/drive
   ```

   Authorize **as the region10 account**, exchange the code and copy the refresh token. Use it as
   `GMAIL_REFRESH_TOKEN` (or in the token file). Drive reuses the Gmail values unless `DRIVE_CREDENTIALS_FILE`
   is set.

3. In region10's Google Drive, make a folder, e.g. "Online Application for Leave - Files (restricted)". Do not
   share it with anyone. Open it: the folder id is the last part of the address,
   `https://drive.google.com/drive/folders/<folder id>`.
4. In `.env`:

   ```
   STORAGE_PROVIDER=google_drive
   GOOGLE_DRIVE_FOLDER_ID=<folder id>
   ```

5. Restart the API, file a test leave and check that its PDF appears in the folder.

## If Google Cloud is blocked: email by SMTP (`MAIL_PROVIDER=smtp`)

Some Google Workspace admins do not let office accounts use the Google Cloud Console. Email can then go out
through Google's mail server with an **App Password** instead. (The Apps Script relay is the other way round
the block; see [gas-relay/README.md](../gas-relay/README.md).)

**Why do this:** sign-in codes and "waiting for your signature" emails must really be sent in production.

1. Sign in to <https://myaccount.google.com> **as region10**. Under **Security**, turn on **2-Step
   Verification** if it is off.
2. Open <https://myaccount.google.com/apppasswords>, name it "Leave app" and click **Create**. Copy the
   16-letter password. (If the page says the setting is not available, the Workspace admin has turned App
   Passwords off: use the Apps Script relay instead.)
3. On the server, save the password in `secrets/smtp-password` (git ignores `secrets/`), then in `.env`:

   ```
   MAIL_PROVIDER=smtp
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=region10@dhsud.gov.ph
   SMTP_PASSWORD_FILE=/app/secrets/smtp-password
   SMTP_FROM=DHSUD Region 10 Leave <region10@dhsud.gov.ph>
   ```

4. Restart the API and request a sign-in code for your own address.

The App Password is a real secret: never commit it and never paste it in chat. Google Workspace allows about
2,000 emails a day this way.
