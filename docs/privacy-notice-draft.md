# Privacy notice: server version (approved by the DPO on 2026-12-07)

> **Approved.** Ace confirmed the DPO's approval of the proposed wording below on 2026-12-07. It is now in
> `packages/shared/src/privacy.ts` (version `2026-12-07`). This page is kept as the record of what changed.

The privacy notice is shown before a person's first filing (RA 10173, Data Privacy Act). Its text lives in
`packages/shared/src/privacy.ts` and was approved by the Data Protection Officer for the GAS app on 2026-11-25.

Only one paragraph is no longer true on the server version: where the records are kept. Below is the current
wording and the proposed wording. **Everything else stays word for word.** `privacy.ts` is not changed until the
DPO approves the new wording; then set a new `version` date there and keep `approved: true`.

## The paragraph that changes (the third one)

| Current (GAS, approved 2026-11-25)                                                                                                      | Proposed (server version)                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Records are kept in the office Google Workspace account and retained according to the National Archives schedule for personnel records. | Records are kept in DHSUD Region X's own database on an office server (or a private server the office rents), with nightly backups. The printed forms (PDF) and specimen signatures are kept in a private folder of the office Google Drive account. Records are retained according to the National Archives schedule for personnel records. |

## The paragraphs that stay the same

1. DHSUD Region X collects the details in this form (your name, office, position, salary, the type, dates and reason
   of your leave, and the actions of your signatories) to process your application for leave under CSC rules.
2. Details about illness or other sensitive matters are personal and sensitive information. Only you, your
   signatories, HR and the system administrator can see them. Emails never include them.
3. _(the paragraph above)_
4. You may ask to see or correct your information through HR or the Data Protection Officer.

## Questions for the DPO

- If the server is a rented private server (VPS) and not an office PC, should the notice name the provider or the
  country where it is?
- Should the notice say how long backups are kept? The nightly backups are kept 14 days (`KEEP_DAYS` in
  [deploy.md](deploy.md)).
- If the office decides to keep PDFs and signatures on the server instead of Google Drive
  (`STORAGE_PROVIDER=local`), the second sentence of the new paragraph is dropped.
