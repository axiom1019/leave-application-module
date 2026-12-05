/*
 * CSC Form No. 6 (Revised 2020), Application for Leave, as one HTML document, ported from the GAS
 * app's form6.ts. The browser prints it (Print) and the server turns the same HTML into a PDF, so it
 * sticks to tables, borders and fixed font sizes. Pure function: no database.
 */
import {
  formatInclusiveDates,
  formatLongDate,
  LEAVE_TYPES,
  LOCATION_CHOICES,
  OTHER_PURPOSE_CHOICES,
  othersText,
  SICK_CHOICES,
  STUDY_CHOICES,
} from '@leave/shared';
import { FORM6_CSS } from './form6.css';
import { applicantName, esc, signatureBlock, signatureRecord, type FormView } from './form.parts';
import { DHSUD_SEAL_PNG_BASE64 } from './seal';

const box = (on: boolean) => `<span class="cb">${on ? 'X' : '&nbsp;'}</span>`;
const line = (value: string, width = '100%') =>
  `<span class="ln" style="width:${width}">${value ? esc(value) : '&nbsp;'}</span>`;

/** Salary as printed on the office's form: "Php 57,165.00" when it is a plain amount. */
export function salaryText(salary: string): string {
  const amount = Number(salary.replace(/[^0-9.]/g, ''));
  const hasLetters = /[a-z]/i.test(salary.replace(/^\s*php\s*/i, ''));
  if (!salary.trim() || !Number.isFinite(amount) || hasLetters) {
    return salary;
  }
  return `Php ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function header(view: FormView): string {
  const app = view.app;
  return `
    <table class="head"><tr>
      <td class="small" style="vertical-align:top;white-space:nowrap"><i><b>Civil Service Form No. 6</b><br><b>Revised 2020</b></i></td>
      <td style="width:1%;vertical-align:top;white-space:nowrap"><div class="stamp">Stamp of Date of Receipt</div><div class="tiny" style="text-align:right;margin-top:2px;white-space:nowrap">Ref. ${esc(app.id)}</div></td>
    </tr></table>
    <table class="head"><tr>
      <td style="width:14%"><img src="data:image/png;base64,${DHSUD_SEAL_PNG_BASE64}" style="height:68px;margin-left:16px" alt=""></td>
      <td class="agency">Republic of the Philippines<br><span class="nm">${esc(view.agencyName)}</span><br><span class="ad">${esc(view.agencyAddress)}</span></td>
      <td style="width:6%"></td>
    </tr></table>
    <div class="title">APPLICATION FOR LEAVE</div>
    <table class="bx">
      <tr>
        <td style="width:40%"><div class="lbl">1.&nbsp;&nbsp;OFFICE/DEPARTMENT</div><div class="office">${esc(app.office)}</div></td>
        <td><table class="nm3"><tr>
            <td class="lbl" style="text-align:left;width:16%">2.&nbsp;&nbsp;NAME :</td>
            <td class="h" style="width:24%">(Last)</td><td class="h" style="width:36%">(First)</td><td class="h">(Middle)</td></tr>
          <tr><td></td><td class="v">${esc(app.lastName)}</td><td class="v">${esc(app.firstName)}</td><td class="v">${esc(app.middleName)}</td></tr></table></td>
      </tr>
      <tr>
        <td colspan="2" style="padding:6px 5px">
          <table class="row3"><tr>
            <td class="lbl" style="width:1%">3.&nbsp;&nbsp;DATE&nbsp;OF&nbsp;FILING</td><td class="u" style="width:18%">${esc(formatLongDate(app.filedOn))}</td>
            <td class="lbl" style="width:1%;padding-left:10px">4.&nbsp;&nbsp;POSITION</td><td class="u">${esc(app.position)}</td>
            <td class="lbl" style="width:1%;padding-left:10px">5.&nbsp;&nbsp;SALARY</td><td class="u" style="width:16%">${esc(salaryText(app.salary)) || '&nbsp;'}</td>
          </tr></table>
        </td>
      </tr>
    </table>`;
}

function details(view: FormView): string {
  const app = view.app;
  const d = app.details;
  const typeRows = LEAVE_TYPES.filter((type) => type.for === 'REGULAR' && type.code !== 'OTHERS')
    .map(
      (type) =>
        `<div class="opt">${box(app.leaveType === type.code)}${esc(type.label)} <span class="tiny">(${esc(type.basis)})</span></div>`,
    )
    .join('');
  const othersLabel = othersText(app.leaveType, app.leaveTypeOther, d.hours);
  const plural = app.workingDays === 1 ? '' : 's';
  const applicantSig = view.applicantSignatureBase64
    ? `<img class="sig" src="data:image/png;base64,${view.applicantSignatureBase64}" alt="signature">`
    : '&nbsp;';
  const located = (where: 'PH' | 'ABROAD') => (d.location === where ? (d.locationText ?? '') : '');
  const ill = (where: 'HOSPITAL' | 'OUTPATIENT') => (d.sick === where ? (d.illness ?? '') : '');
  return `
    <div class="sect">6. DETAILS OF APPLICATION</div>
    <table class="bx">
      <tr>
        <td style="width:55%"><div class="lbl">6.A TYPE OF LEAVE TO BE AVAILED OF</div>
          ${typeRows}
          <div class="opt" style="margin-top:6px"><i>Others:</i> ${box(othersLabel !== null)}${line(othersLabel ?? '', '75%')}</div>
        </td>
        <td><div class="lbl">6.B DETAILS OF LEAVE</div>
          <div class="small"><i>In case of Vacation/Special Privilege Leave:</i></div>
          <div class="opt">${box(d.location === 'PH')}${LOCATION_CHOICES.PH} ${line(located('PH'), '45%')}</div>
          <div class="opt">${box(d.location === 'ABROAD')}${LOCATION_CHOICES.ABROAD} (Specify) ${line(located('ABROAD'), '40%')}</div>
          <div class="small" style="margin-top:4px"><i>In case of Sick Leave:</i></div>
          <div class="opt">${box(d.sick === 'HOSPITAL')}${SICK_CHOICES.HOSPITAL} (Specify Illness) ${line(ill('HOSPITAL'), '30%')}</div>
          <div class="opt">${box(d.sick === 'OUTPATIENT')}${SICK_CHOICES.OUTPATIENT} (Specify Illness) ${line(ill('OUTPATIENT'), '28%')}</div>
          <div class="small" style="margin-top:4px"><i>In case of Special Leave Benefits for Women:</i></div>
          <div class="opt">(Specify Illness) ${line(app.leaveType === 'SLBW' ? (d.illness ?? '') : '', '60%')}</div>
          <div class="small" style="margin-top:4px"><i>In case of Study Leave:</i></div>
          <div class="opt">${box(d.study === 'MASTERS')}${STUDY_CHOICES.MASTERS}</div>
          <div class="opt">${box(d.study === 'BAR')}${STUDY_CHOICES.BAR}</div>
          <div class="small" style="margin-top:4px"><i>Other purpose:</i></div>
          <div class="opt">${box(d.otherPurpose === 'MONETIZATION')}${OTHER_PURPOSE_CHOICES.MONETIZATION}</div>
          <div class="opt">${box(d.otherPurpose === 'TERMINAL')}${OTHER_PURPOSE_CHOICES.TERMINAL}</div>
        </td>
      </tr>
      <tr>
        <td><div class="lbl">6.C NUMBER OF WORKING DAYS APPLIED FOR</div>
          <div class="val" style="margin:2px 0 6px 12px"><span class="inl" style="text-align:left;min-width:2.4in">${app.workingDays} day${plural}</span></div>
          <div class="lbl">INCLUSIVE DATES</div>
          <div class="val" style="margin-left:12px"><span class="inl" style="text-align:left;min-width:2.4in">${esc(formatInclusiveDates(app.dates))}</span></div>
        </td>
        <td><div class="lbl">6.D COMMUTATION</div>
          <div class="opt">${box(!app.commutationRequested)}Not Requested</div>
          <div class="opt">${box(app.commutationRequested)}Requested</div>
          <div class="sigblock"><div class="sigmark">${applicantSig}</div>
            <div class="signame">${esc(applicantName(app))}</div>
            <div class="sigcap">(Signature of Applicant)</div></div>
        </td>
      </tr>
    </table>`;
}

function action(view: FormView): string {
  const { sections, cao } = view;
  const a7 = sections['7A'];
  const b7 = sections['7B'];
  const c7 = sections['7C'];
  const cr = a7?.signature?.credits;
  // A disapproval from either recommender shows; otherwise the first one's decision.
  const recommenders = [b7?.signature, cao?.signature];
  const recSig =
    recommenders.find((sig) => sig?.decision === 'FOR_DISAPPROVAL') ?? b7?.signature ?? cao?.signature;
  const recommendation = recSig?.decision ?? '';
  const c7sig = c7?.signature;
  const approved = c7sig?.decision === 'APPROVED';
  const disapproved = c7sig?.decision === 'DISAPPROVED';
  const supervisor = cao
    ? `<table class="two"><tr><td>${signatureBlock(b7, '(Immediate Supervisor)')}</td><td>${signatureBlock(cao, '(Authorized Officer)')}</td></tr></table>`
    : signatureBlock(b7, '(Immediate Supervisor)');
  return `
    <div class="sect">7. DETAILS OF ACTION ON APPLICATION</div>
    <table class="bx">
      <tr>
        <td style="width:55%"><div class="lbl">7.A CERTIFICATION OF LEAVE CREDITS</div>
          <div class="center small" style="margin:3px 0">As of ${line(cr?.asOf ? formatLongDate(cr.asOf) : '', '45%')}</div>
          <table class="cred">
            <tr><td style="width:34%">&nbsp;</td><td><b>Vacation Leave</b></td><td><b>Sick Leave</b></td></tr>
            <tr><td><i>Total Earned</i></td><td>${esc(cr?.vlEarned ?? '')}</td><td>${esc(cr?.slEarned ?? '')}</td></tr>
            <tr><td><i>Less this application</i></td><td>${esc(cr?.vlLess ?? '')}</td><td>${esc(cr?.slLess ?? '')}</td></tr>
            <tr><td><i>Balance</i></td><td>${esc(cr?.vlBalance ?? '')}</td><td>${esc(cr?.slBalance ?? '')}</td></tr>
          </table>
          ${signatureBlock(a7, '(Authorized Officer)')}
        </td>
        <td><div class="lbl">7.B RECOMMENDATION</div>
          <div class="opt">${box(recommendation === 'FOR_APPROVAL')}For approval</div>
          <div class="opt">${box(recommendation === 'FOR_DISAPPROVAL')}For disapproval due to ${line(recommendation === 'FOR_DISAPPROVAL' ? (recSig?.reason ?? '') : '', '50%')}</div>
          <div class="opt">${line('', '95%')}</div>
          ${supervisor}
        </td>
      </tr>
      <tr>
        <td><div class="lbl">7.C APPROVED FOR:</div>
          <div class="opt">${line(approved ? (c7sig?.daysWithPay ?? '') : '', '22%')} days with pay</div>
          <div class="opt">${line(approved ? (c7sig?.daysWithoutPay ?? '') : '', '22%')} days without pay</div>
          <div class="opt">${line(approved ? (c7sig?.othersSpecify ?? '') : '', '22%')} others (Specify)</div>
        </td>
        <td><div class="lbl">7.D DISAPPROVED DUE TO:</div>
          <div class="opt">${line(disapproved ? (c7sig?.reason ?? '') : '', '95%')}</div>
          <div class="opt">${line('', '95%')}</div>
        </td>
      </tr>
      <tr><td colspan="2">${signatureBlock(c7, '(Authorized Official)')}</td></tr>
    </table>`;
}

export function renderForm6(view: FormView): string {
  const page = `<div class="page">${header(view)}${details(view)}${action(view)}
    <div class="tiny" style="margin-top:4px">Generated by the DHSUD Region X Online Application for Leave · ${esc(view.app.id)}</div>
  </div>`;
  const record = signatureRecord(view, DHSUD_SEAL_PNG_BASE64, 'Application for Leave', (s) =>
    s.replace(/^7/, '7.'),
  );
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(view.app.id)} Application for Leave</title><style>${FORM6_CSS}</style></head><body>${page}${record}</body></html>`;
}
