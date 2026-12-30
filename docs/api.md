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
    inboxCount: number          // applications waiting for this person's signature now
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
  for this address. Try again in an hour." Requests for one address are counted one after another, so requests
  sent at the same moment can't pass the limit.
- Only an active employee actually gets an email: "Your sign-in code: NNNNNN". The code works for 10 minutes.
- Only `sha256(email + ':' + code)` is stored, never the code.
- `/code/verify` uses the newest unused, unexpired code. Every guess uses up one of 5 tries, counted and checked in
  one database step, so guesses sent at the same moment can't pass the limit. Any failure gives
  400 VALIDATION "That code is wrong or has expired. Request a new code." with the `code` field marked.

**Sessions.** The cookie holds a random 32-byte token; the database keeps only its SHA-256 hash. A session
ends after `SESSION_HOURS` (default 6), on sign-out, or as soon as HR marks the person inactive (checked on
every request).

**Roles.** Later routes use `requireAuth` then `authorize('HR', 'ADMIN')`. Anyone without one of the named
roles gets 403 "You do not have access to this." `authorize` is the only place roles are checked.

**Audit log.** Each sign-in and sign-out writes a row to `audit_logs`: `SIGN_IN_GOOGLE`, `SIGN_IN_CODE`,
`SIGN_IN_DEV` (development only) and `SIGN_OUT`, with the person, their email and the request id.

## Leave applications (`apps/api/src/modules/applications/`)

Everyone signed in may call these; the rules about who may do what are in the services. Anyone who may not see an
application gets 404 "Application not found." (not 403), so nobody can find out which numbers exist. Every change
answers with the application as it is now (`ApplicationDetail`, `packages/shared/src/applications.ts`).

| Route                                        | Who may call                                    | Input                                                                      | Answer                                  |
| -------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------- |
| `POST /api/applications`                     | Anyone who may file (see `me.canFile`)          | `{ idempotencyKey, form }` (`fileLeaveInput`)                              | 201 `ApplicationDetail`                 |
| `GET /api/applications/mine`                 | Anyone                                          | none                                                                       | `ApplicationSummary[]`, newest first    |
| `GET /api/applications/inbox`                | Anyone                                          | none                                                                       | What waits for the caller, oldest first |
| `GET /api/applications`                      | HR, admin                                       | query `status`, `year`, `query`                                            | `ApplicationSummary[]`, newest first    |
| `GET /api/applications/:id`                  | Applicant, HR, past signers, the current signer | none                                                                       | `ApplicationDetail`                     |
| `POST /api/applications/:id/sign`            | The signatory named for the current step        | `signInput`: `{ method, version, decision, … }`                            | `ApplicationDetail`                     |
| `POST /api/applications/:id/paper-signature` | HR, admin (not on their own application)        | `recordPaperInput`: `signInput` without `method`, plus `signerEmployeeId?` | `ApplicationDetail`                     |
| `POST /api/applications/:id/withdraw`        | The last signer, before the next one acts       | none                                                                       | `ApplicationDetail`                     |
| `POST /api/applications/:id/cancel`          | Applicant or HR, while nobody has signed        | `{ reason? }`                                                              | `ApplicationDetail`                     |
| `POST /api/applications/:id/file`            | HR, admin (not their own)                       | `{ remarks? }`                                                             | `ApplicationDetail`                     |
| `POST /api/applications/:id/central-office`  | HR, admin (not their own)                       | `{ decision: 'APPROVED' \| 'DISAPPROVED', remarks? }`                      | `ApplicationDetail`                     |

### The rules (ported from the GAS app)

**Filing.** Items 1–5 (office, name, position, salary) are copied from the employee record. Dates are sorted and
duplicates dropped. Working days skip weekends, holidays and the person's days off (`leaveDays` in
`packages/shared/src/scheduleRules.ts`); half days count 0.5. Refused with:

- 403 when filing is limited to pilot divisions (Settings) and the person's division is not one of them.
- 400 "A half day must be one of your working days in the dates picked."
- 400 "The dates you picked are all days off or holidays." (Maternity leave may have zero working days.)
- 409 "You already have leave application LA-… covering some of these dates." (open = not cancelled or
  disapproved)
- 400 "Contract of service staff can file CTO or Wellness Leave only." / "Solo parent leave is for staff HR has
  marked as solo parents." / "Home visit leave is for the Regional Director."
- 400 "N hours is more than the D working days you picked (H hours)." (CTO)
- 400 "Special privilege leave can only be filed for dates in YYYY, the year you file it."

Only the 6.B details that belong to the leave type are kept. The number is `LA-YYYY-NNNN` from the
`application_counters` row for the year, which stays locked until the filing is saved, so two people filing at once
never get the same number. Sending the same `idempotencyKey` again returns the same application. CTO, wellness,
special privilege and solo parent leave beyond what is left are refused (`checkCreditBalance` in
`creditsCheck.ts`, see "Leave credits" below).

**The signing order** is copied from Settings when the application is filed, so a later change applies to new
applications only. By default: Division Chief (7.B) → Supervising AO (7.A) → CAO (7.B, when "CAO recommends" is
on and someone active holds the role) → Regional Director (7.C). The chief step is skipped (unless it is set to
7.C) for a chief's own leave and for divisions marked "no chief". The CAO step is skipped for the CAO's own leave
and for COS wellness leave. **The Regional Director's own leave** has only the Supervising AO (7.A); HR then files
it as FORWARDED and later records Central Office's decision (remarks are added to HR's with " · ").

**Who may sign a step today**: the division's chief; anyone active with the role (Supervising AO, CAO, Regional
Director); for the Regional Director step also today's OIC, who signs as "OIC, Regional Director". Never the
applicant. An OIC who already signed the application (for example as its Division Chief) may not also approve it
as OIC (403); the Regional Director does. One person may hold several other steps (Division Chief, Supervising AO,
CAO) and signs each section separately, as in GAS.

**Signing.** 409 "This application is no longer waiting for signatures." · 409 STALE_VERSION "The application changed
while you were reviewing it. Please review it again." · 403 "Only the signatory named for this section can sign it."
· 400 "That decision does not apply to this section." (7.A: CERTIFIED; 7.B: FOR_APPROVAL or FOR_DISAPPROVAL;
7.C: APPROVED or DISAPPROVED) · e-signing: 403 "E-signing is not switched on yet.", 400 "Upload your specimen
signature first (My signature).", 400 "Give the reason for disapproval." After the last step the application is
FOR_FILING; HR filing makes it APPROVED or DISAPPROVED by the 7.C decision.

**Paper signatures.** HR records a hand signature already on the paper form, for the one person who can sign the
step, or the one named in `signerEmployeeId` (else 400 "Choose who signed the form."). A signer can't withdraw a
signature HR recorded for them.

**Withdraw and cancel.** 403 "Only the person who signed last can withdraw, and only before the next signatory
acts." · 409 "An application can be cancelled only before anyone signs it. Ask HR."

**Emails** (`apps/api/src/modules/notify/notify.service.ts`) go to the next signers and the applicant on every
step, and to HR (the Settings address, or everyone with the HR role) when signing is done. They never name the type
of leave or an illness; personal (non-govmail) addresses get only the status and the link. They are sent after the
change is saved, and a failed email never undoes the change.

**Locks.** Each change locks the application's row (`SELECT … FOR UPDATE`), so two signatories acting at once take
turns and the second gets STALE_VERSION. Filing locks the applicant's row, so two filings at once can't both pass
the overlap check. Every change writes an audit row in the same transaction (`FILE_LEAVE`, `SIGN_PAPER`, `ESIGN`,
`RECORD_PAPER_SIGNATURE`, `WITHDRAW_SIGNATURE`, `CANCEL`, `FILE_BY_HR`, `CENTRAL_OFFICE_DECISION`).

## Printing and signatures (`apps/api/src/modules/printout/`, `signatures/`, `storage/`)

| Route                            | Who may call                       | Input                  | Answer                                          |
| -------------------------------- | ---------------------------------- | ---------------------- | ----------------------------------------------- |
| `GET /api/applications/:id/form` | Anyone who may see the application | none                   | `{ html, fileName }`: the printable form        |
| `GET /api/applications/:id/pdf`  | Anyone who may see the application | none                   | The same form as `application/pdf` (a download) |
| `GET /api/signatures/me`         | Anyone                             | none                   | `{ pngBase64 }` (null when none is on file)     |
| `PUT /api/signatures/me`         | Anyone                             | `uploadSignatureInput` | `{ ok: true }`; logged as `UPLOAD_SIGNATURE`    |

### The rules (ported from the GAS app's printout.ts, form6.ts and wellnessForm.ts)

- Wellness leave of COS staff prints on the region's form FORM-ASHRDD-031 (Revision 0, effective 01 July 2026),
  with the purpose and, once the Supervising AO has certified (7.A), the wellness days left that year. Everything
  else, including regular staff's wellness leave, prints on CSC Form No. 6 (Revised 2020).
- The form shows every signature recorded so far. A paper signature reads "(signed on the paper copy)"; an
  e-signature shows the signer's specimen and "Electronically signed <date and time>". While a step is unsigned,
  the signatory's name is printed when exactly one person (not an OIC) can sign it.
- The CAO's 7.B recommendation prints beside the Immediate Supervisor's.
- When any section was e-signed, an extra "ELECTRONIC SIGNATURE RECORD" page lists each e-signature, to attach to
  the paper form.
- The applicant's own specimen signature, when on file, prints over their name.
- When HR files an application, the final PDF is saved in storage and its key kept as `pdfFileId`. If that fails,
  the filing still stands and the error is logged (as in the GAS app).
- The PDF is the same HTML rendered by headless Chromium (`pdf.service.ts`); the GAS app used Apps Script's
  converter. File name: `<id> Application for Leave - <Last name>.pdf` (or `Wellness Leave Application`).
- Storage (`STORAGE_PROVIDER`): `local` keeps files in `STORAGE_DIR` (default `storage/`, git-ignored, files
  readable only by the server's user); `google_drive` uploads to the private Drive folder `GOOGLE_DRIVE_FOLDER_ID`
  with the region10 OAuth token (not tried against real Google yet). Tests use an in-memory store.

## Calendar and import (`apps/api/src/modules/calendar/`, `import/`)

| Route                    | Who may call                  | Input                                 | Answer              |
| ------------------------ | ----------------------------- | ------------------------------------- | ------------------- |
| `GET /api/calendar`      | HR, admin, RD, Supervising AO | query `month=YYYY-MM`                 | `LeaveCalendarDto`  |
| `POST /api/import/staff` | HR, admin                     | `importStaffInput`: `{ apply, rows }` | `ImportRowResult[]` |

### The rules (ported from the GAS app's leaveCalendar.ts and importStaff.ts)

- The calendar lists Monday to Friday of the month (holidays named), every active person (and inactive people who
  had leave), grouped by division (ORD first, then by code) and by surname. A day of leave is a working day of an
  application that is PENDING, FOR_FILING, FORWARDED or APPROVED, by the person's schedule that week (a
  compressed-week Friday is off). Cancelled and disapproved leave is left out.
- The CSV download ("Download for Sheets") is made in the browser from the same data, as in the GAS app: a title
  line, a header with the days and the totals per leave type, one line per person.
- Import: `apply: false` checks every row and saves nothing (the preview); `apply: true` saves every valid row in
  one transaction and skips rows with problems. People are matched by email: an existing person is updated (roles,
  signature and anything left blank stay), a new one is added. A new person needs a name, email and division; the
  position may be blank (staff fill it in under My profile; **changed** from GAS, Ace 2026-12-05). A VL/SL balance needs its "as of" date and replaces
  the leave card balance; COC hours become one COC entry "Opening COC balance (import)". Logged as `IMPORT_STAFF`.

## Import from the GAS app (`apps/api/src/modules/gasImport/`)

| Route                        | Who may call         | Input                                    | Answer                                        |
| ---------------------------- | -------------------- | ---------------------------------------- | --------------------------------------------- |
| `POST /api/admin/import-gas` | System administrator | The GAS export file's JSON (up to 50 MB) | `{ exportedAt, exportedBy, counts, skipped }` |

Same service as `npm run import:gas <file>`. See [migrate-from-gas.md](migrate-from-gas.md).

## Staff, divisions, holidays, OIC and settings

| Route                        | Who may call                 | Input                                                              | Answer                                                                   |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `GET /api/bootstrap`         | Anyone signed in             | none                                                               | `{ settings, holidays, today }`                                          |
| `GET /api/settings`          | HR, admin                    | none                                                               | `SettingsDto`                                                            |
| `PUT /api/settings`          | Admin                        | `settingsInput`                                                    | `SettingsDto`                                                            |
| `GET /api/holidays`          | Anyone signed in             | none                                                               | `HolidayDto[]`                                                           |
| `POST /api/holidays`         | HR, admin                    | `{ date, name }`                                                   | `HolidayDto[]` (adds, or renames that date)                              |
| `DELETE /api/holidays/:date` | HR, admin                    | none                                                               | `HolidayDto[]`                                                           |
| `GET /api/divisions`         | Anyone signed in             | none                                                               | `DivisionDto[]`                                                          |
| `POST /api/divisions`        | HR, admin                    | `saveDivisionInput`                                                | `DivisionDto`                                                            |
| `PUT /api/divisions/:id`     | HR, admin                    | `saveDivisionInput`                                                | `DivisionDto`                                                            |
| `GET /api/oic`               | Regional Director, admin, HR | none                                                               | `OicDto[]` (not removed)                                                 |
| `POST /api/oic`              | Regional Director, admin     | `{ employeeId, startDate, endDate, remarks? }`                     | `OicDto[]`                                                               |
| `DELETE /api/oic/:id`        | Regional Director, admin     | none                                                               | `OicDto[]`                                                               |
| `GET /api/employees`         | HR, admin; Regional Director | none                                                               | `EmployeeDto[]` (the RD gets active staff only, without email or salary) |
| `POST /api/employees`        | HR, admin                    | `saveEmployeeInput`                                                | `EmployeeDto`                                                            |
| `PUT /api/employees/:id`     | HR, admin                    | `saveEmployeeInput` (with `version`)                               | `EmployeeDto`                                                            |
| `PUT /api/profile`           | Anyone signed in             | `{ version, lastName, firstName, middleName?, position, salary? }` | `EmployeeDto`                                                            |

Rules: an email is registered once (409 "x@… is already registered to Name."). Only the administrator may give or
remove the HR role (403 "Only the system administrator can give or remove the HR role."); nobody is made
administrator here, and whoever has it keeps it. A division chief must be an active employee. The OIC must be
a Division Chief (the role, or named as a division's chief; **changed** from GAS, Ace 2026-12-05). OIC dates may not
overlap another OIC's (409 "Another OIC is already assigned from … to ….") **My profile** changes only the name,
position and salary, is logged (`UPDATE_OWN_PROFILE`), and is refused (403) when the administrator switches
"profileSelfEdit" off. Every save writes an audit row (`SAVE_SETTINGS`, `SAVE_HOLIDAY`, `DELETE_HOLIDAY`,
`CREATE_DIVISION`, `UPDATE_DIVISION`, `ASSIGN_OIC`, `REMOVE_OIC`, `REGISTER_EMPLOYEE`, `UPDATE_EMPLOYEE`).

## Leave credits and work schedules (`apps/api/src/modules/credits/`)

| Route                                     | Who                       | Body                                            | Answer                                     |
| ----------------------------------------- | ------------------------- | ----------------------------------------------- | ------------------------------------------ |
| `GET /api/credits/me`                     | Anyone signed in          | none                                            | `CreditsDto` (your own)                    |
| `GET /api/credits/me/coc`                 | Anyone signed in          | none                                            | `CocDto[]` (your own, newest first)        |
| `GET /api/credits`                        | HR, admin, Supervising AO | none                                            | `CreditsDto[]` (active staff)              |
| `PUT /api/credits/:employeeId`            | HR, admin                 | `{ asOf, vlBalance, slBalance }`                | `CreditsDto[]`                             |
| `GET /api/credits/:employeeId/coc`        | HR, admin, Supervising AO | none                                            | `CocDto[]`                                 |
| `POST /api/credits/:employeeId/coc`       | HR, admin                 | `{ earnedOn, hours, reference, kind? }`         | `CocDto[]`                                 |
| `DELETE /api/credits/coc/:entryId`        | HR, admin                 | none                                            | `CocDto[]` (soft delete: undoes the entry) |
| `GET /api/credits/:employeeId/tardiness`  | HR, admin, Supervising AO | none                                            | `TardinessDto[]`                           |
| `POST /api/credits/:employeeId/tardiness` | HR, admin                 | `{ month: 'YYYY-MM', minutes, remarks? }`       | `TardinessDto[]`                           |
| `DELETE /api/credits/tardiness/:entryId`  | HR, admin                 | none                                            | `TardinessDto[]`                           |
| `GET /api/schedules?week=YYYY-MM-DD`      | HR, admin                 | none (week must be a Monday)                    | `WeekScheduleRow[]`                        |
| `PUT /api/schedules`                      | HR, admin                 | `{ week, changes: [{ employeeId, schedule }] }` | `WeekScheduleRow[]`                        |

### The rules (ported from the GAS app's credits.ts)

- **Regular staff** get VL, SL, Forced (5 a year, taken from VL), Special privilege (3 a year), Wellness (5 a
  year), CTO, and Solo parent (7 a year) only when HR marks them as solo parents. **COS staff** get CTO and
  Wellness only.
- **VL and SL** = the leave card balance HR entered "as of" a date, plus 1.25 for every month-end since, less
  approved leave dated after it (in credit days: 1.25 a day on a compressed week, 0.625 a half day). Late and
  undertime for months after the leave card date come off VL at minutes / 480.
- **On hold**: leave that is PENDING, FOR_FILING or FORWARDED already counts against what is available.
- **CTO** comes from COC hours (8 = 1 day). Approved CTO and HR deductions use the oldest COC first, only COC
  earned on or before the date and not lapsed; a COC can be used until December 31 of the year after it is earned (`cocExpiresOn`; Ace's rule, e.g. all COC earned in 2026 lapse after December 31, 2027). A deduction is stored
  as negative hours and is refused above what is left (400 "Only N hours of CTO are left to deduct.").
- **At filing**, CTO, wellness, SPL and solo parent leave beyond what is left are refused in both leave credits
  modes: 400 "You have 2 days of Wellness Leave left, after 3 on hold in other applications. This application
  needs 3." VL and SL are never refused for a low balance (extra days are leave without pay, as in the GAS app).
- **The 7.A prefill** (`creditsPrefill` on the application) is filled only when Settings say leave credits are
  TRACKED, for the 7.A signer and HR, for regular staff whose leave card balance is entered.
- Refused: a COC dated in the future (400 "The COC date is in the future."), late/undertime for COS (400) or for
  a month not yet come (400 "That month has not come yet.").
- Every change holds the person's row locked until it is saved, and writes an audit row (`SAVE_CREDITS`,
  `ADD_COC`, `DEDUCT_CTO`, `DELETE_COC`, `ADD_TARDINESS`, `DELETE_TARDINESS`, `SET_SCHEDULE`).

## Attendance: biometric upload (`apps/api/src/modules/attendance/`)

| Route                                        | Who       | Body                                                        | Answer                              |
| -------------------------------------------- | --------- | ----------------------------------------------------------- | ----------------------------------- |
| `POST /api/attendance/upload`                | HR, admin | `uploadAttendanceInput`: `{ apply, fileName, rows, links }` | `AttendanceUploadResult`            |
| `GET /api/attendance/uploads`                | HR, admin | none                                                        | `AttendanceUploadDto[]` (latest 50) |
| `PUT /api/attendance/days/:employeeId/:date` | HR, admin | `correctDayInput`: `{ amIn, amOut, pmIn, pmOut, reason }`   | 204                                 |
| `GET /api/attendance/summary?month=YYYY-MM`  | HR, admin | none                                                        | `AttendanceSummaryRow[]`            |
| `POST /api/attendance/tardiness`             | HR, admin | `{ month }`                                                 | `SendTardinessResult`               |

### The rules

- The web page reads the ZKTeco report in the browser (`readXls` and `readBiometricTable` in
  `packages/shared`) and sends only its rows: AC-No., name, date, Morning/Afternoon (AM/PM), clock in, clock out.
  The report's own On duty, Late and Early columns are ignored (they come from the device's settings).
- People are matched by **Biometric ID** (`employees.biometric_id`, the AC-No.). An AC-No. nobody has gets a
  suggestion by name (whole last name + first word of the first name, accents and initials ignored, only when
  exactly one person fits). HR confirms or picks; on save the pick becomes that person's Biometric ID, taken away
  from anyone who had it. One person can't be picked for two AC-Nos.
- `apply: false` is a preview and saves nothing. `apply: true` saves every linked AC-No.'s days in one
  transaction, adds a `biometric_uploads` row and an `UPLOAD_BIOMETRIC` audit entry. Unlinked AC-Nos. are skipped.
- One `attendance_days` row per person per day (AM in/out, PM in/out as `HH:MM`). Uploading a day again: the new
  file's punches win, blanks keep the old punches.
- HR corrections (`hrTools.service.ts`): HR types a day's four punches and a reason (audit `CORRECT_PUNCHES`, with
  before and after). Uploads never change a corrected day again.
- Sending tardiness: each regular, linked person's late + undertime for the month becomes one Tardiness row
  "From DTR: …" (deducted from VL, CSC MC No. 16, s. 2010). Sending the month again replaces those rows; rows HR
  typed by hand stay. COS staff are skipped (no VL).
- A late day earns no COC: `saveCoc` refuses OVERTIME on a date the DTR shows late (office rule, Ace 2026-12-16).
- The body may be up to 5 MB (about a month of rows for the whole office; `app.ts`).

### Daily Time Record (`dtr.service.ts`, `packages/shared/src/dtrRules.ts`)

| Route                                           | Who                  | Answer                                                                                         |
| ----------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /api/dtr/me?month=YYYY-MM`                 | Anyone signed in     | `DtrDto` (your own month)                                                                      |
| `GET /api/dtr/:employeeId?month=…`              | HR, admin            | `DtrDto`                                                                                       |
| `GET /api/dtr/me/form?month=…`                  | Anyone signed in     | `{ html, fileName }`: CS Form 48, printable                                                    |
| `GET /api/dtr/me/pdf?month=…`                   | Anyone signed in     | the same as a PDF file                                                                         |
| `GET /api/dtr/:employeeId/form?month=…`, `/pdf` | HR, admin            | as above, for anyone                                                                           |
| `POST /api/dtr/me/marks`                        | Anyone signed in     | `saveTravelMarkInput`: `{ kind, number, dateFrom, dateTo, part?, purpose? }` → `TravelMarkDto` |
| `POST /api/dtr/:employeeId/marks`               | HR, admin            | the same, for anyone                                                                           |
| `DELETE /api/dtr/marks/:markId`                 | The owner, HR, admin | none (soft delete)                                                                             |

- Office hours (Ace, 2026-12-16): in at 7:00 AM, lunch 12:00 to 1:00 PM, out at 4:00 PM (skeletal/regular, Mon-Fri)
  or 6:00 PM (compressed, Mon-Thu). No grace period.
- Late = minutes after 7:00 + minutes after 1:00 PM. Undertime = minutes before 12:00 + minutes before the end of
  the day. CS Form 48's Undertime column shows both together. A late day can't earn COC or overtime (`late: true`).
- Each day: `OK`, `ABSENT` (a saved day with no punches), `HALF_ABSENT`, `INCOMPLETE` (a half-day with only an in
  or only an out), `NOT_UPLOADED` (no row yet), `DAY_OFF` (weekend, compressed Friday), `HOLIDAY`. The schedule is
  the one in force that week (work schedules page).
- The printout (`printout/dtrForm.ts`) is CS Form No. 48, two copies side by side on A4. Days off, holidays and
  absences are written across the time cells. The employee signs; the Regional Director signs as In Charge.
- Leave (`leaveOnDates` in `dtr.service.ts`): applications signed by everyone (`FOR_FILING`) or `APPROVED` count; a
  whole day reads `LEAVE` with no late, undertime or absence. A half day's half is read from the punches (Ace): no afternoon check-in = afternoon off;
  no morning check-out = morning off (then a morning clock-in counts as the afternoon arrival). Leave still being signed (`PENDING`, `FORWARDED`) is
  shown with `approved: false` and counts nothing. The printout writes the leave type across the day, or
  "VL (1/2 day)" across the half.
- Travel Orders and Locator Slips (`travel_marks`, `travel.service.ts`): staff type the number, no approval
  (Ace, 2026-12-16). Whole day, or morning / afternoon for a single day. The part covered counts no late, undertime
  or absence; a whole day shows `TRAVEL`. The printout writes "T.O. No. …" / "L.S. No. …" across the day or half.

## 201 files (`apps/api/src/modules/records/`)

"Officer" is the 201 file officer (`RECORDS`) or the administrator. The viewer and the other officers get 403.

| Route                                                                          | Who                          | What                                                                                      |
| ------------------------------------------------------------------------------ | ---------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /api/records`                                                             | Officer                      | `RecordSummaryDto[]`: everyone, with counts only                                          |
| `GET /api/records/me`                                                          | Anyone signed in             | `RecordDto`: your own file                                                                |
| `GET /api/records/:employeeId`                                                 | Officer                      | `RecordDto` (audit `VIEW_201_FILE`)                                                       |
| `PUT /api/records/me/personal`                                                 | Anyone, if `profileSelfEdit` | `savePersonalInput`, with the `version` last seen (0 the first time)                      |
| `PUT /api/records/:employeeId/personal`                                        | Officer                      | the same, for anyone                                                                      |
| `POST /api/records/:employeeId/service`, `PUT`/`DELETE …/:entryId`             | Officer                      | `saveServiceEntryInput`. Only one line may have no end date                               |
| `POST /api/records/:employeeId/eligibilities`, `PUT`/`DELETE …/:eligibilityId` | Officer                      | `saveEligibilityInput`                                                                    |
| `POST /api/records/:employeeId/documents`                                      | Officer                      | `uploadDocumentInput`: a PDF, PNG or JPEG up to 10 MB as base64; the real type is checked |
| `GET /api/records/documents/:documentId/file`                                  | The owner, Officer           | the file (audit `DOWNLOAD_201_DOCUMENT` when it is someone else's)                        |
| `DELETE /api/records/documents/:documentId`                                    | Officer                      | none (soft delete; the file stays in storage)                                             |

- The viewer can read the audit log, so 201 entries hold only whose file it was and which items changed, never a
  value, a title or the kind of paper.
- Which papers count as "missing" is `EXPECTED_DOCUMENTS` in `packages/shared/src/records.ts`.
- With `STORAGE_PROVIDER=apps_script`, the relay needs the new version of `gas-relay/src/Code.js` and `setup` run
  once more, which makes the "201 files" folder.

## Audit log (`apps/api/src/modules/audit/`)

| Method | Route        | Who       | What                                                                                                       |
| ------ | ------------ | --------- | ---------------------------------------------------------------------------------------------------------- |
| GET    | `/api/audit` | HR, ADMIN | `?entityId=&limit=` (1 to 500, default 200). Newest first: `{ at (PHT), actor, action, entityId, detail }` |

Ported from the GAS app's `api_audit`. The page is "Audit log" in the menu (`/admin/audit`). Nothing in the app
changes or deletes audit rows, and the database refuses to.
