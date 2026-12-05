# API routes

Every route is under `/api`. Answers are JSON. Errors always have the same shape:

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "Something you can show the user",
    "requestId": "…",
    "fields": []
  }
}
```

`fields` is there only when the error is about a form field. The codes are in `packages/shared/src/errors.ts`.

**Writes and security.** Every `POST`, `PUT`, `PATCH` and `DELETE` must come from the app's own website (the
browser's `Origin` header must be in `FRONTEND_URL`). Writes made while signed in must also send the
`X-CSRF-Token` header with the `csrfToken` from `/api/auth/me`; `apps/web/src/lib/api.ts` does this for you.

## Health

| Route             | Who may call | Input | Answer                                                                                  |
| ----------------- | ------------ | ----- | --------------------------------------------------------------------------------------- |
| `GET /api/health` | Anyone       | none  | `{ status, database, app, environment, time }`. 503 when the database can't be reached. |

## Sign-in (`apps/api/src/modules/auth/`)

The sign-in routes (`google`, `code/request`, `code/verify`) allow 20 tries per 15 minutes from one address.
Their answers are never cached. A successful sign-in sets the `leave_sid` cookie (httpOnly, so page scripts
can't read it) and answers with the same `SessionDto` as `/me`.

| Route                           | Who may call               | Input                                                       | Answer                                              |
| ------------------------------- | -------------------------- | ----------------------------------------------------------- | --------------------------------------------------- |
| `GET /api/auth/me`              | Anyone                     | none                                                        | `SessionDto` (below). `me` is null when signed out. |
| `POST /api/auth/google`         | Anyone                     | `{ credential }` from Google's button                       | `SessionDto`                                        |
| `POST /api/auth/code/request`   | Anyone                     | `{ email }`                                                 | `{ sent: true }`, registered or not                 |
| `POST /api/auth/code/verify`    | Anyone                     | `{ email, code }` (6 digits)                                | `SessionDto`                                        |
| `POST /api/auth/sign-out`       | Signed in, with CSRF token | none                                                        | 204, and the cookie is cleared                      |
| `GET /api/auth/dev/people`      | Development and tests only | none                                                        | `[{ key, name, roles }]` (the seeded test people)   |
| `POST /api/auth/dev/sign-in-as` | Development and tests only | `{ key }`: staff, cos, chief, ao, cao, rd, oic, hr or admin | `SessionDto`                                        |

`SessionDto` (`packages/shared/src/auth.ts`):

```ts
{
  me: {
    employee: EmployeeDto,      // the person's record, with divisionName and fullName
    isOicToday: boolean,        // named OIC Regional Director for today (Manila date)
    scheduleChanges: [{ from, schedule }],   // oldest first
    isSignatory: boolean,       // has a signing role, chairs a division, or has been named OIC
    canFile: boolean,
    cannotFileReason: string,   // '' when canFile is true
    inboxCount: number          // 0 until Phase 4
  } | null,
  csrfToken: string | null,
  environment: 'development' | 'test' | 'production',
  privacy: { text, approved, version }
}
```

### The rules

**Google** (`/google`). The API checks the token with Google (it must be made for `GOOGLE_CLIENT_ID`, and the
email must be verified). Then:

- The email must end in `@GOVMAIL_DOMAIN` (dhsud.gov.ph). Otherwise: 403 "Google sign-in is for @dhsud.gov.ph
  accounts. Sign in with an emailed code instead."
- It must belong to an active employee. Otherwise: 403 "This Google account is not registered for this system…".
- The first time, the Google account id is saved on the employee. After that the employee is found by that id,
  and a different Google account using the same address is refused.
- When `GOOGLE_CLIENT_ID` is empty: 503 "Google sign-in is not set up on the server…".

**Emailed code** (`/code/request`, then `/code/verify`).

- `/code/request` always answers `{ sent: true }`, so nobody can use it to find out who is registered.
- At most 5 requests per address per hour (registered or not). The 6th: 429 "Too many codes were requested
  for this address. Try again in an hour."
- Only an active employee actually gets an email: "Your sign-in code: NNNNNN". The code works for 10 minutes.
- Only `sha256(email + ':' + code)` is stored, never the code.
- `/code/verify` uses the newest unused, unexpired code. A wrong code uses up one of 5 tries. Any failure gives
  400 VALIDATION "That code is wrong or has expired. Request a new code." with the `code` field marked.

**Sessions.** The cookie holds a random 32-byte token; the database keeps only its SHA-256 hash. A session
ends after `SESSION_HOURS` (default 6), on sign-out, or as soon as HR marks the person inactive (checked on
every request).

**Roles.** Later routes use `requireAuth` then `authorize('HR', 'ADMIN')`. Anyone without one of the named
roles gets 403 "You do not have access to this." `authorize` is the only place roles are checked.

**Audit log.** Each sign-in and sign-out writes a row to `audit_logs`: `SIGN_IN_GOOGLE`, `SIGN_IN_CODE`,
`SIGN_IN_DEV` (development only) and `SIGN_OUT`, with the person, their email and the request id.
