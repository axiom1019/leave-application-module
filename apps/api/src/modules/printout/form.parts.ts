/*
 * Pieces both printed forms share (CSC Form No. 6 and the wellness form): the shapes of a section's
 * signature, HTML escaping, the signature block, and the Electronic Signature Record page. Ported from
 * the GAS app's form6.ts.
 */
import { formatInclusiveDates, formatLongDate, manilaDateTime, type Section } from '@leave/shared';
import type { App } from '../applications/applications.model';

/** One recorded signature, as the form prints it. */
export interface PrintSignature {
  section: Section;
  method: 'PAPER' | 'ESIGN';
  decision: string;
  reason: string;
  signedAt: Date;
  credits: {
    asOf: string;
    vlEarned: string;
    vlLess: string;
    vlBalance: string;
    slEarned: string;
    slLess: string;
    slBalance: string;
  };
  daysWithPay: string;
  daysWithoutPay: string;
  othersSpecify: string;
}

export interface SectionView {
  section: Section;
  /** Name and title printed under the signature line. */
  name: string;
  title: string;
  signature: PrintSignature | null;
  /** PNG base64 of the specimen signature, only for e-signatures. */
  imageBase64: string | null;
  /** The OIC signs for the RD: "For the Regional Director," above the signature, own position, (Officer-In-Charge). */
  forRd?: boolean;
}

export interface FormView {
  app: App;
  agencyName: string;
  agencyAddress: string;
  sections: Partial<Record<Section, SectionView>>;
  /** The CAO's 7.B recommendation, printed beside the Immediate Supervisor's. */
  cao?: SectionView;
  /** The applicant's e-signature (PNG base64), printed over their name when on file. */
  applicantSignatureBase64: string | null;
  /** Wellness form only: days left after this application, printed once 7.A is signed. */
  remainingDays: number | null;
}

export function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** "JUAN S. DELA CRUZ": first name, middle initial, last name. */
export function applicantName(app: App): string {
  const middle = app.middleName ? `${app.middleName.charAt(0)}. ` : '';
  return `${app.firstName} ${middle}${app.lastName}`.toUpperCase();
}

export function signatureBlock(view: SectionView | undefined, caption: string): string {
  const sig = view?.signature ?? null;
  let mark = '&nbsp;';
  if (sig?.method === 'ESIGN' && view?.imageBase64) {
    mark = `<img class="sig" src="data:image/png;base64,${view.imageBase64}" alt="signature">`;
  } else if (sig?.method === 'PAPER') {
    mark = '<span class="note">(signed on the paper copy)</span>';
  }
  let esignNote = '';
  if (sig?.method === 'ESIGN') {
    esignNote = `<div class="note">Electronically signed ${esc(manilaDateTime(sig.signedAt.getTime()))}</div>`;
  }
  const name = view?.name ? esc(view.name.toUpperCase()) : '&nbsp;';
  const forRd = view?.forRd === true;
  const cap = forRd && caption.startsWith('(') ? '(Officer-In-Charge)' : caption;
  return `<div class="sigblock">
    ${forRd ? '<div class="forrd">For the Regional Director,</div>' : ''}
    <div class="sigmark">${mark}</div>
    <div class="signame">${name}</div>
    <div class="sigcap">${view?.title ? esc(view.title) : ''}</div>
    <div class="sigcap">${esc(cap)}</div>
    ${esignNote}
  </div>`;
}

const ACTIONS: Record<string, string> = {
  CERTIFIED: 'Certified leave credits',
  FOR_APPROVAL: 'Recommended approval',
  FOR_DISAPPROVAL: 'Recommended disapproval',
  APPROVED: 'Approved',
  DISAPPROVED: 'Disapproved',
};

/** The extra page listing every e-signature, to attach to the paper form; '' when none. */
export function signatureRecord(
  view: FormView,
  seal: string,
  what: string,
  partOf: (s: Section) => string,
): string {
  const all = [...Object.values(view.sections), view.cao].filter((s): s is SectionView => s !== undefined);
  const esigned = all.filter((s) => s.signature?.method === 'ESIGN');
  if (esigned.length === 0) {
    return '';
  }
  const app = view.app;
  const rows = esigned
    .map((s) => {
      const sig = s.signature as PrintSignature;
      const reason = sig.reason ? `<br><span class="small">${esc(sig.reason)}</span>` : '';
      const image = s.imageBase64
        ? `<img class="sig" src="data:image/png;base64,${s.imageBase64}" alt="">`
        : '';
      return `<tr><td>${esc(partOf(sig.section))}</td><td>${esc(s.name)}<br><span class="small">${esc(s.title)}</span></td><td>${esc(ACTIONS[sig.decision] ?? sig.decision)}${reason}</td><td>${esc(manilaDateTime(sig.signedAt.getTime()))}</td><td>${image}</td></tr>`;
    })
    .join('');
  return `<div class="page break">
    <div class="center"><img src="data:image/png;base64,${seal}" style="height:56px" alt=""><br><b>${esc(view.agencyName)}</b><br><span class="small">${esc(view.agencyAddress)}</span></div>
    <div class="title">ELECTRONIC SIGNATURE RECORD</div>
    <p>${what} <b>${esc(app.id)}</b> of <b>${esc(`${app.firstName} ${app.lastName}`)}</b>, filed ${esc(formatLongDate(app.filedOn))}, inclusive dates ${esc(formatInclusiveDates(app.dates))}.</p>
    <p class="small">The signatories below signed their sections electronically in the HRIS while away from the office. Attach this record to the paper form.</p>
    <table class="rec">
      <tr><th>Section</th><th>Signatory</th><th>Action</th><th>Date and time (PHT)</th><th>Signature</th></tr>
      ${rows}
    </table>
    <p class="tiny" style="margin-top:10px">Each e-signature is logged with the signer's account, the time and the application reference in the system's audit log.</p>
  </div>`;
}
