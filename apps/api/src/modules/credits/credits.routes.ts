/*
 * /api/credits: leave balances, COC entries, Certificates of COC Earned and late/undertime. Anyone
 * signed in reads their own (GET /me, GET /me/history, GET /me/coc, GET /me/coc-certificates, and prints their own
 * certificates). HR, the administrator and the Supervising AO read everyone's; only HR and the administrator
 * change them. /api/schedules: HR's weekly work schedules and office hours memos (HR and the administrator).
 */
import { Router, type RequestHandler } from 'express';
import {
  id,
  isScheduleOfficer,
  managesLeaveOf,
  seesLeave,
  seesLeaveOf,
  seesSchedules,
  type EmploymentType,
  month,
  saveCocInput,
  saveCreditsInput,
  saveTardinessInput,
  saveOfficeHoursInput,
  saveWeekSchedulesInput,
  weekQuery,
} from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { applicationsOf } from '../applications/lists.service';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../lib/errors';
import { allow, rolesOf } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { deleteCoc, listCoc, saveCoc } from './coc.service';
import { certificateFor, certificatePdf, listCertificates } from './cocCertificates.service';
import { creditHistory, listCredits, myCredits, saveCredits } from './credits.service';
import {
  officeMemos,
  removeOfficeHours,
  saveOfficeHours,
  saveWeekSchedules,
  weekSchedules,
} from './schedules.service';
import { deleteTardiness, listTardiness, saveTardiness } from './tardiness.service';

/*
 * Each leave officer sees and changes the credits of their own group (regular, or COS/JO); the viewer
 * and the Supervising AO (for 7.A) look at everyone's but change nothing (Ace, 2026-12-18).
 */
type Roles = ReturnType<typeof rolesOf>;
const seesCreditsOf = (roles: Roles, type: EmploymentType) =>
  seesLeaveOf(roles, type) || roles.has('SUPERVISING_AO');

async function employmentTypeOf(employeeId: string): Promise<EmploymentType> {
  const person = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { employmentType: true },
  });
  if (person === null) {
    throw new AppError('NOT_FOUND', 'Employee not found.');
  }
  return person.employmentType;
}

/** Guards a route on one person (the :employeeId, or the owner of the :entryId's entry). */
function forPerson(
  check: (roles: Roles, type: EmploymentType) => boolean,
  ownerOf?: (entryId: string) => Promise<string | null>,
): RequestHandler {
  return async (req, _res, next) => {
    let employeeId: string | null;
    if (ownerOf) {
      employeeId = await ownerOf(id.parse(req.params.entryId));
      if (employeeId === null) {
        throw new AppError('NOT_FOUND', 'That entry is not there.');
      }
    } else {
      employeeId = id.parse(req.params.employeeId);
    }
    if (!check(rolesOf(req.auth?.employee), await employmentTypeOf(employeeId))) {
      throw new AppError('FORBIDDEN', 'You do not have access to this.');
    }
    next();
  };
}
const canView = forPerson(seesCreditsOf);
const canManage = forPerson(managesLeaveOf);
const cocOwner = async (entryId: string) =>
  (await prisma.cocEntry.findUnique({ where: { id: entryId }, select: { employeeId: true } }))?.employeeId ??
  null;
const tardinessOwner = async (entryId: string) =>
  (await prisma.tardiness.findUnique({ where: { id: entryId }, select: { employeeId: true } }))?.employeeId ??
  null;

export const creditsRouter = Router();
creditsRouter.use(requireAuth, requireCsrf);

creditsRouter.get('/me', async (req, res) => {
  res.json(await myCredits(actorOf(req)));
});

/** Transaction details of your own credits: every amount earned and deducted, with the balance after. */
creditsRouter.get('/me/history', async (req, res) => {
  res.json(await creditHistory(actorOf(req).employee.id));
});

/** Your own COC entries, with the date each lapses. */
creditsRouter.get('/me/coc', async (req, res) => {
  res.json(await listCoc(actorOf(req).employee.id));
});

/** Your own Certificates of COC Earned, one per month you earned COC. */
creditsRouter.get('/me/coc-certificates', async (req, res) => {
  res.json(await listCertificates(actorOf(req).employee.id));
});

/** One certificate as printable HTML (the person themselves, HR, the administrator, the Supervising AO). */
creditsRouter.get('/:employeeId/coc-certificates/:month/form', async (req, res) => {
  res.json(
    await certificateFor(actorOf(req), id.parse(req.params.employeeId), month.parse(req.params.month)),
  );
});

creditsRouter.get('/:employeeId/coc-certificates/:month/pdf', async (req, res) => {
  const pdf = await certificatePdf(
    actorOf(req),
    id.parse(req.params.employeeId),
    month.parse(req.params.month),
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(pdf.fileName)}`);
  res.send(pdf.bytes);
});

creditsRouter.get('/:employeeId/coc-certificates', canView, async (req, res) => {
  res.json(await listCertificates(id.parse(req.params.employeeId)));
});

creditsRouter.get('/:employeeId/history', canView, async (req, res) => {
  res.json(await creditHistory(id.parse(req.params.employeeId)));
});

/** Every leave the person applied for, whatever its status (the "Leave applied" tab). */
creditsRouter.get('/:employeeId/applications', canView, async (req, res) => {
  res.json(await applicationsOf(id.parse(req.params.employeeId)));
});

creditsRouter.get(
  '/',
  allow((roles) => seesLeave(roles) || roles.has('SUPERVISING_AO')),
  async (req, res) => {
    const roles = rolesOf(req.auth?.employee);
    res.json((await listCredits()).filter((row) => seesCreditsOf(roles, row.employmentType)));
  },
);

creditsRouter.put('/:employeeId', canManage, async (req, res) => {
  const input = saveCreditsInput.parse(req.body);
  res.json(await saveCredits(actorOf(req), id.parse(req.params.employeeId), input));
});

creditsRouter.get('/:employeeId/coc', canView, async (req, res) => {
  res.json(await listCoc(id.parse(req.params.employeeId)));
});

creditsRouter.post('/:employeeId/coc', canManage, async (req, res) => {
  const input = saveCocInput.parse(req.body);
  res.json(await saveCoc(actorOf(req), id.parse(req.params.employeeId), input));
});

creditsRouter.delete('/coc/:entryId', forPerson(managesLeaveOf, cocOwner), async (req, res) => {
  res.json(await deleteCoc(actorOf(req), id.parse(req.params.entryId)));
});

creditsRouter.get('/:employeeId/tardiness', canView, async (req, res) => {
  res.json(await listTardiness(id.parse(req.params.employeeId)));
});

creditsRouter.post('/:employeeId/tardiness', canManage, async (req, res) => {
  const input = saveTardinessInput.parse(req.body);
  res.json(await saveTardiness(actorOf(req), id.parse(req.params.employeeId), input));
});

creditsRouter.delete('/tardiness/:entryId', forPerson(managesLeaveOf, tardinessOwner), async (req, res) => {
  res.json(await deleteTardiness(actorOf(req), id.parse(req.params.entryId)));
});

export const schedulesRouter = Router();
schedulesRouter.use(requireAuth, requireCsrf, allow(seesSchedules));
// The schedule officer changes; the viewer only looks (Ace, 2026-12-18).
const scheduleOfficer = allow(isScheduleOfficer);

schedulesRouter.get('/', async (req, res) => {
  const { week } = weekQuery.parse(req.query);
  res.json(await weekSchedules(week));
});

schedulesRouter.put('/', scheduleOfficer, async (req, res) => {
  const input = saveWeekSchedulesInput.parse(req.body);
  res.json(await saveWeekSchedules(actorOf(req), input));
});

schedulesRouter.get('/office-hours', async (_req, res) => {
  res.json(await officeMemos(prisma));
});

schedulesRouter.post('/office-hours', scheduleOfficer, async (req, res) => {
  res.json(await saveOfficeHours(actorOf(req), saveOfficeHoursInput.parse(req.body)));
});

schedulesRouter.delete('/office-hours/:memoId', scheduleOfficer, async (req, res) => {
  res.json(await removeOfficeHours(actorOf(req), id.parse(req.params.memoId)));
});
