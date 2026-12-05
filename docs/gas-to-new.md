# From the GAS app to this one

Every server function (`api_*` in the GAS app's `backend/src/api/endpoints.ts`) and every page of the GAS app,
with where it lives now. Checked against the GAS repo's branch `claude/gas-export` (48 functions), which is
`main` plus the "Export data" button.

**Missing** marks something the new app does not have. **Changed** marks a difference on purpose.

## Server functions

| GAS function               | Who (GAS)                 | New route                                       | Notes                                                                                                                     |
| -------------------------- | ------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `api_session`              | anyone                    | `GET /api/auth/me`                              |                                                                                                                           |
| `api_requestCode`          | anyone                    | `POST /api/auth/code/request`                   |                                                                                                                           |
| `api_verifyCode`           | anyone                    | `POST /api/auth/code/verify`                    |                                                                                                                           |
| —                          | —                         | `POST /api/auth/google`                         | **Changed**: GAS signed people in from their Google session; here the Google button sends a token.                        |
| `api_signOut`              | signed in                 | `POST /api/auth/sign-out`                       |                                                                                                                           |
| `api_bootstrap`            | signed in                 | `GET /api/bootstrap`                            |                                                                                                                           |
| `api_myApplications`       | signed in                 | `GET /api/applications/mine`                    |                                                                                                                           |
| `api_fileLeave`            | signed in                 | `POST /api/applications`                        |                                                                                                                           |
| `api_getApplication`       | who may see it            | `GET /api/applications/:id`                     |                                                                                                                           |
| `api_cancelApplication`    | applicant                 | `POST /api/applications/:id/cancel`             |                                                                                                                           |
| `api_formHtml`             | who may see it            | `GET /api/applications/:id/form`                |                                                                                                                           |
| `api_formPdf`              | who may see it            | `GET /api/applications/:id/pdf`                 | **Changed**: PDF made by Chromium instead of Apps Script.                                                                 |
| `api_inbox`                | signatories               | `GET /api/applications/inbox`                   |                                                                                                                           |
| `api_sign`                 | the step's signatory      | `POST /api/applications/:id/sign`               |                                                                                                                           |
| `api_recordPaperSignature` | HR, ADMIN                 | `POST /api/applications/:id/paper-signature`    |                                                                                                                           |
| `api_withdrawSignature`    | the signer                | `POST /api/applications/:id/withdraw`           |                                                                                                                           |
| `api_recordCentralOffice`  | HR, ADMIN                 | `POST /api/applications/:id/central-office`     |                                                                                                                           |
| `api_fileApplication`      | HR, ADMIN                 | `POST /api/applications/:id/file`               |                                                                                                                           |
| `api_listApplications`     | HR, ADMIN                 | `GET /api/applications`                         |                                                                                                                           |
| `api_leaveCalendar`        | HR, ADMIN, RD             | `GET /api/calendar?month=`                      |                                                                                                                           |
| `api_listEmployees`        | HR, ADMIN, RD (short)     | `GET /api/employees`                            |                                                                                                                           |
| `api_saveEmployee`         | HR, ADMIN                 | `POST /api/employees`, `PUT /api/employees/:id` |                                                                                                                           |
| `api_listDivisions`        | signed in                 | `GET /api/divisions`                            |                                                                                                                           |
| `api_saveDivision`         | HR, ADMIN                 | `POST /api/divisions`, `PUT /api/divisions/:id` |                                                                                                                           |
| `api_listHolidays`         | signed in                 | `GET /api/holidays`                             |                                                                                                                           |
| `api_saveHoliday`          | HR, ADMIN                 | `POST /api/holidays`                            |                                                                                                                           |
| `api_deleteHoliday`        | HR, ADMIN                 | `DELETE /api/holidays/:date`                    |                                                                                                                           |
| `api_listOic`              | RD, ADMIN, HR             | `GET /api/oic`                                  |                                                                                                                           |
| `api_saveOic`              | RD, ADMIN                 | `POST /api/oic`                                 |                                                                                                                           |
| `api_deleteOic`            | RD, ADMIN                 | `DELETE /api/oic/:id`                           |                                                                                                                           |
| `api_getSettings`          | HR, ADMIN                 | `GET /api/settings`                             |                                                                                                                           |
| `api_saveSettings`         | ADMIN                     | `PUT /api/settings`                             |                                                                                                                           |
| `api_myCredits`            | signed in                 | `GET /api/credits/me`                           | Also `GET /api/credits/me/coc` (**Changed**: staff see their own COC and lapse dates).                                    |
| `api_listCredits`          | HR, ADMIN, Supervising AO | `GET /api/credits`                              |                                                                                                                           |
| `api_saveCredits`          | HR, ADMIN                 | `PUT /api/credits/:employeeId`                  |                                                                                                                           |
| `api_listCoc`              | HR, ADMIN, Supervising AO | `GET /api/credits/:employeeId/coc`              |                                                                                                                           |
| `api_saveCoc`              | HR, ADMIN                 | `POST /api/credits/:employeeId/coc`             |                                                                                                                           |
| `api_deleteCoc`            | HR, ADMIN                 | `DELETE /api/credits/coc/:entryId`              |                                                                                                                           |
| `api_listTardiness`        | HR, ADMIN, Supervising AO | `GET /api/credits/:employeeId/tardiness`        |                                                                                                                           |
| `api_saveTardiness`        | HR, ADMIN                 | `POST /api/credits/:employeeId/tardiness`       |                                                                                                                           |
| `api_deleteTardiness`      | HR, ADMIN                 | `DELETE /api/credits/tardiness/:entryId`        |                                                                                                                           |
| `api_weekSchedules`        | HR, ADMIN                 | `GET /api/schedules?week=`                      |                                                                                                                           |
| `api_saveWeekSchedules`    | HR, ADMIN                 | `PUT /api/schedules`                            |                                                                                                                           |
| `api_importStaff`          | HR, ADMIN                 | `POST /api/import/staff`                        |                                                                                                                           |
| `api_uploadSignature`      | signed in                 | `PUT /api/signatures/me`                        |                                                                                                                           |
| `api_mySignature`          | signed in                 | `GET /api/signatures/me`                        |                                                                                                                           |
| `api_saveMyProfile`        | signed in                 | `PUT /api/profile`                              |                                                                                                                           |
| `api_audit`                | HR, ADMIN                 | `GET /api/audit?entityId=&limit=`               | Added in Phase 10 (it was the one missing route).                                                                         |
| `api_exportData`           | ADMIN                     | —                                               | Not needed: it is the GAS side of the move. Here the other side is `POST /api/admin/import-gas` and `npm run import:gas`. |

New routes with no GAS function: `GET /api/health` (server check), `POST /api/admin/import-gas` (ADMIN), and
the development-only `/api/auth/dev/*` (never in production).

## Pages

| GAS page (menu)               | Who (GAS)                 | New page                                                 | Notes                                                                                                   |
| ----------------------------- | ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Login (with "Can't sign in?") | anyone                    | `/login`                                                 |                                                                                                         |
| My leave                      | everyone                  | `/` Home, `/mine` My applications, `/credits` My credits | **Changed**: GAS put the list, the credits card and the File button on one page.                        |
| File leave (pop-up)           | everyone who may file     | `/file` File leave                                       | **Changed**: a page instead of a pop-up.                                                                |
| Application (pop-up)          | who may see it            | `/applications/:id`                                      | **Changed**: a page instead of a pop-up. Sign, withdraw, paper signature, file, print and PDF are here. |
| For my action                 | signatories               | `/inbox` Inbox                                           | Menu shows it to signatories and HR (GAS: signatories or anyone with items waiting).                    |
| All applications              | HR, ADMIN                 | `/hr/applications`                                       |                                                                                                         |
| Leave calendar                | HR, ADMIN, RD             | `/hr/calendar`                                           |                                                                                                         |
| Leave credits                 | HR, ADMIN, Supervising AO | `/hr/credits`, one person: `/hr/credits/:id`             |                                                                                                         |
| Work schedules                | HR, ADMIN                 | `/hr/schedules`                                          |                                                                                                         |
| People                        | HR, ADMIN                 | `/admin/employees` Staff                                 |                                                                                                         |
| Import staff                  | HR, ADMIN                 | `/hr/import`                                             |                                                                                                         |
| Setup → Divisions             | HR, ADMIN                 | `/admin/divisions`                                       | **Changed**: GAS Setup tabs became separate menu items.                                                 |
| Setup → Holidays              | HR, ADMIN                 | `/admin/holidays`                                        |                                                                                                         |
| Setup → OIC Regional Director | HR, ADMIN, RD             | `/admin/oic` OIC                                         |                                                                                                         |
| Setup → Settings              | HR, ADMIN                 | `/admin/settings`                                        | The GAS "Export data" button is not here (nothing to export to).                                        |
| Setup → Audit log             | HR, ADMIN                 | `/admin/audit` Audit log                                 | Added in Phase 10 (it was the one missing page).                                                        |
| My e-signature                | everyone                  | `/signature` My signature                                |                                                                                                         |
| My profile                    | everyone                  | `/profile`                                               |                                                                                                         |
| —                             | —                         | `/admin/import-gas` Import from GAS (ADMIN)              | New: brings the GAS data over.                                                                          |
| —                             | —                         | `/health`                                                | New: shows whether the API and database answer.                                                         |

## What is still not the same

- **Nothing is missing** from the lists above after Phase 10.
- Sign-in with Google, Gmail sending and Google Drive storage are written but have not been tried with the real
  region10 account (they need the Google setup in [google-setup.md](google-setup.md)).
- The privacy notice (`packages/shared/src/privacy.ts`, shown when filing) still says the records are kept in Google Workspace. It needs wording approved by the Data
  Protection Officer for the server version.
- Scheduled jobs: the GAS app sets up no Apps Script triggers, so there is nothing to move. The new app's only
  scheduled job is the nightly backup ([deploy.md](deploy.md)).
