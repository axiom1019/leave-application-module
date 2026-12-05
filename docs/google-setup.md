# Google setup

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
