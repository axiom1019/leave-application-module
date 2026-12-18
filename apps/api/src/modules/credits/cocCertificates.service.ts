/*
 * Certificates of COC Earned (CSC-DBM JC No. 2, s. 2004, item 5.8 and Annex A): one per person for each
 * month they earned COC, issued at the end of that month. The back lists the CTO (and HR's deductions)
 * taken from that month's COC, oldest COC first, as the credits page counts them. Nothing is stored:
 * each certificate is worked out from the COC entries and approved CTO whenever it is shown.
 */
import {
  seesLeaveOf,
  cocExpiresOn,
  fullName,
  manilaDate,
  monthEnd,
  type CocCertificateDto,
  type CocCertificateUse,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { rolesOf } from '../../middleware/authorize';
import type { Db } from '../audit/audit.service';
import { renderCocCertificate } from '../printout/cocCertificate';
import { htmlToPdf } from '../printout/pdf.service';
import { readSettings } from '../settings/settings.service';
import { loadCreditInputs, personOf } from './credits.data';
import { cocLedger, round3, type CreditInputs } from './credits.rules';

/** Pure: the certificates from one person's credit inputs, newest month first. */
export function buildCertificates(inputs: CreditInputs, today: string): CocCertificateDto[] {
  const approvedCto = inputs.apps.filter((app) => app.leaveType === 'CTO' && app.status === 'APPROVED');
  const { taken } = cocLedger(inputs.coc, approvedCto);
  const monthOf = new Map<string, string>();
  const earned = new Map<string, number>();
  for (const entry of inputs.coc) {
    if (entry.hours > 0) {
      const month = entry.earnedOn.slice(0, 7);
      monthOf.set(entry.entryId, month);
      earned.set(month, (earned.get(month) ?? 0) + entry.hours);
    }
  }

  const certificates: CocCertificateDto[] = [];
  for (const [month, hours] of earned) {
    // One row per CTO or deduction, even if it took from several entries of the month.
    const byUse = new Map<string, { date: string; reference: string; hours: number }>();
    for (const take of taken) {
      if (monthOf.get(take.entryId) !== month) {
        continue;
      }
      const key = `${take.date}|${take.reference}`;
      const row = byUse.get(key) ?? { date: take.date, reference: take.reference, hours: 0 };
      row.hours += take.hours;
      byUse.set(key, row);
    }
    let remaining = hours;
    const uses: CocCertificateUse[] = [...byUse.values()]
      .sort((a, b) => a.date.localeCompare(b.date) || a.reference.localeCompare(b.reference))
      .map((use) => {
        remaining -= use.hours;
        return {
          date: use.date,
          reference: use.reference,
          usedHours: round3(use.hours),
          remainingHours: round3(remaining),
        };
      });
    const dateIssued = monthEnd(month);
    certificates.push({
      employeeId: inputs.employeeId,
      employeeName: inputs.employeeName,
      month,
      hours: round3(hours),
      dateIssued,
      issued: today >= dateIssued,
      validUntil: cocExpiresOn(`${month}-01`),
      uses,
      remainingHours: round3(remaining),
    });
  }
  return certificates.sort((a, b) => b.month.localeCompare(a.month));
}

export async function listCertificates(employeeId: string, db: Db = prisma): Promise<CocCertificateDto[]> {
  const person = await personOf(db, employeeId);
  const inputs = (await loadCreditInputs(db, [person])).get(person.id) as CreditInputs;
  return buildCertificates(inputs, manilaDate(Date.now()));
}

/** The active person holding the role, "Juan D. Dela Cruz", or '' if nobody does. */
async function holderOf(role: 'REGIONAL_DIRECTOR' | 'SUPERVISING_AO'): Promise<string> {
  const person = await prisma.employee.findFirst({
    where: { isActive: true, roles: { has: role } },
    orderBy: { createdAt: 'asc' },
  });
  return person === null ? '' : fullName(person);
}

/** The printable certificate: the person themselves, their leave officer, the viewer and the Supervising AO. */
export async function certificateFor(
  actor: Actor,
  employeeId: string,
  month: string,
): Promise<{ html: string; fileName: string }> {
  const self = actor.employee.id === employeeId;
  if (!self) {
    // The leave officer of the person's group, the viewer and the Supervising AO (Ace, 2026-12-18).
    const person = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { employmentType: true },
    });
    const roles = rolesOf(actor.employee);
    if (person === null || !(seesLeaveOf(roles, person.employmentType) || roles.has('SUPERVISING_AO'))) {
      throw new AppError('NOT_FOUND', 'Certificate not found.');
    }
  }
  const certificate = (await listCertificates(employeeId)).find((cert) => cert.month === month);
  if (certificate === undefined) {
    throw new AppError('NOT_FOUND', 'No COC was earned that month.');
  }
  const [headOfOffice, hrmo, settings] = await Promise.all([
    holderOf('REGIONAL_DIRECTOR'),
    holderOf('SUPERVISING_AO'),
    readSettings(),
  ]);
  const html = renderCocCertificate({
    certificate,
    headOfOffice,
    hrmo,
    agencyName: settings.agencyName,
    agencyAddress: settings.agencyAddress,
  });
  const name = certificate.employeeName.replace(/[^A-Za-z0-9 .-]/g, '').trim();
  return { html, fileName: `COC Certificate ${month} ${name}.pdf` };
}

export async function certificatePdf(
  actor: Actor,
  employeeId: string,
  month: string,
): Promise<{ bytes: Buffer; fileName: string }> {
  const form = await certificateFor(actor, employeeId, month);
  return { bytes: await htmlToPdf(form.html), fileName: form.fileName };
}
