/**
 * Privacy notice shown before a person's first filing (RA 10173, Data Privacy Act).
 * Approved: the owner confirmed the DPO's approval of the GAS wording on 2026-11-25, and of the server
 * wording (third paragraph: where records are kept) on 2026-12-07. Any change to the wording needs DPO
 * approval again: set `approved: false` and a new version until then.
 */
export const PRIVACY_NOTICE = {
  version: '2026-12-07',
  approved: true,
  text: [
    'DHSUD Region X collects the details in this form (your name, office, position, salary, the type, dates and reason of your leave, and the actions of your signatories) to process your application for leave under CSC rules.',
    'Details about illness or other sensitive matters are personal and sensitive information. Only you, your signatories, HR and the system administrator can see them. Emails never include them.',
    "Records are kept in DHSUD Region X's own database on an office server (or a private server the office rents), with nightly backups. The printed forms (PDF) and specimen signatures are kept in a private folder of the office Google Drive account. Records are retained according to the National Archives schedule for personnel records.",
    'You may ask to see or correct your information through HR or the Data Protection Officer.',
  ].join('\n\n'),
};
