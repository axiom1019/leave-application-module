# Moving the data over from the GAS app

The old leave app (Google Apps Script, Google Sheets) keeps everything in 12 sheet tabs. To move to this app you
export those tabs from the GAS app into one JSON file, then import that file here. You can do it as many times as
you like: the import matches every row by its id, so a second run changes nothing.

## 1. Export from the GAS app

You need the **system administrator** account of the GAS app (region10@dhsud.gov.ph).

1. Deploy the GAS app version that has "Export data" (branch `claude/gas-export` of
   `axiom1019/LeaveApplication_Page`, once it is merged and pushed with clasp).
2. Open the GAS app, go to **Setup → Settings**, scroll down and click **Export data**.
3. The file `leave-app-export-<environment>-<date>.json` is saved in the private Drive folder
   **"Online Application for Leave - Data exports (restricted)"**. Download it.

The file holds personal data (names, emails, leave and illness details). Keep it in that folder or on the server,
and delete local copies after the import.

What is in the file:

```json
{
  "format": "dhsud-leave-gas-export",
  "version": 1,
  "exportedAt": "2026-12-01T01:00:00.000Z",
  "exportedBy": "region10@dhsud.gov.ph",
  "environment": "production",
  "tables": {
    "Employees": [{ "employee_id": "…", "email": "…", "…": "every column, as text" }],
    "Divisions": [],
    "Applications": [],
    "Signatures": [],
    "OicAssignments": [],
    "Holidays": [],
    "LeaveCredits": [],
    "CocEntries": [],
    "ScheduleChanges": [],
    "Tardiness": [],
    "Settings": [],
    "AuditLog": []
  }
}
```

## 2. Import here

Either on the server's command line:

```bash
npm run import:gas /path/to/leave-app-export-production-2026-12-01.json
```

or, signed in as the system administrator, on the **Import from GAS** page (choose the file).

Both print how many rows went into each table and list every row that was skipped, with the reason. Example (the
sample file in `apps/api/src/modules/gasImport/testdata/`, run twice):

```text
Divisions             8 imported
Employees             8 imported
Holidays              1 imported
Settings              9 imported
Applications          5 imported
Signatures            4 imported
OicAssignments        1 imported
LeaveCredits          1 imported
CocEntries            1 imported
ScheduleChanges       1 imported
Tardiness             1 imported
AuditLog             27 imported

0 row(s) skipped.
```

The whole import is one transaction: if anything unexpected fails, nothing is saved.

## How rows are matched and changed

| GAS tab         | New table(s)                    | Matched by                    | Notes                                                                                                                      |
| --------------- | ------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Divisions       | divisions                       | id, or the same division code | Chiefs are set after the people are in.                                                                                    |
| Employees       | employees                       | id, or the same email         | A person already here with the same email keeps their id; every reference to the GAS id is pointed at it. Roles as in GAS. |
| Holidays        | holidays                        | date                          |                                                                                                                            |
| Settings        | settings                        | key                           | Only the settings this app uses.                                                                                           |
| Applications    | applications, application_steps | LA number                     | `flow_json` becomes the steps; `commutation` becomes yes/no.                                                               |
| Signatures      | signatures                      | id                            | `data_json` (reason, 7.A credits, 7.C days) becomes columns.                                                               |
| OicAssignments  | oic_assignments                 | id                            |                                                                                                                            |
| LeaveCredits    | leave_credits                   | person                        |                                                                                                                            |
| CocEntries      | coc_entries                     | id                            | Deductions stay negative hours.                                                                                            |
| ScheduleChanges | schedule_changes                | id                            |                                                                                                                            |
| Tardiness       | tardiness                       | id                            | Month `2026-11` is kept as November 1, 2026.                                                                               |
| AuditLog        | audit_logs                      | id                            | Only added, never changed (the log is append-only).                                                                        |

Also:

- The yearly LA number counter moves up to the highest imported number, so the next application continues the
  numbering.
- Specimen signatures and filed PDFs stay in the GAS app's Drive folders. Their Drive file ids are kept as
  `gdrive:<id>`, so this app can read them when `STORAGE_PROVIDER=google_drive` uses the same region10 account.
  With `local` storage those images and PDFs are not shown until they are copied over.
- Who made a row ("created by") that is not a person in the file (for example "setup") becomes the person the row is
  about (credits, COC, schedules, late/undertime, OIC) or nobody (settings, audit log).
- Sign-in sessions and codes are not imported: everyone signs in again.
- The import itself is written to the audit log as `IMPORT_GAS`.

## Why a row is skipped

The report gives the tab, the row's id and the first problem, for example `Employees not-an-id: employee_id: not a
valid id` or `Applications LA-2026-0099: applicant_id: not in the file`. Fix the row in the sheet, export again and
import again; the rows already in are left as they are.
