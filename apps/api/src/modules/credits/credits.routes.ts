/*
 * /api/credits: leave balances, COC entries, Certificates of COC Earned and late/undertime. Anyone
 * signed in reads their own (GET /me, GET /me/history, GET /me/coc, GET /me/coc-certificates, and prints their own
 * certificates). HR, the administrator and the Supervising AO read everyone's; only HR and the administrator
 * change them. /api/schedules: HR's weekly work schedules and office hours memos (HR and the administrator).
 */
import { Router } from 'express';
import {
  id,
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
import { authorize } from '../../middleware/authorize';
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

const canView = authorize('HR', 'ADMIN', 'SUPERVISING_AO');
const canManage = authorize('HR', 'ADMIN');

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

creditsRouter.get('/', canView, async (_req, res) => {
  res.json(await listCredits());
});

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

creditsRouter.delete('/coc/:entryId', canManage, async (req, res) => {
  res.json(await deleteCoc(actorOf(req), id.parse(req.params.entryId)));
});

creditsRouter.get('/:employeeId/tardiness', canView, async (req, res) => {
  res.json(await listTardiness(id.parse(req.params.employeeId)));
});

creditsRouter.post('/:employeeId/tardiness', canManage, async (req, res) => {
  const input = saveTardinessInput.parse(req.body);
  res.json(await saveTardiness(actorOf(req), id.parse(req.params.employeeId), input));
});

creditsRouter.delete('/tardiness/:entryId', canManage, async (req, res) => {
  res.json(await deleteTardiness(actorOf(req), id.parse(req.params.entryId)));
});

export const schedulesRouter = Router();
schedulesRouter.use(requireAuth, requireCsrf, authorize('HR', 'ADMIN'));

schedulesRouter.get('/', async (req, res) => {
  const { week } = weekQuery.parse(req.query);
  res.json(await weekSchedules(week));
});

schedulesRouter.put('/', async (req, res) => {
  const input = saveWeekSchedulesInput.parse(req.body);
  res.json(await saveWeekSchedules(actorOf(req), input));
});

schedulesRouter.get('/office-hours', async (_req, res) => {
  res.json(await officeMemos(prisma));
});

schedulesRouter.post('/office-hours', async (req, res) => {
  res.json(await saveOfficeHours(actorOf(req), saveOfficeHoursInput.parse(req.body)));
});

schedulesRouter.delete('/office-hours/:memoId', async (req, res) => {
  res.json(await removeOfficeHours(actorOf(req), id.parse(req.params.memoId)));
});
