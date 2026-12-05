/*
 * /api/credits: leave balances, COC entries and late/undertime. Anyone signed in reads their own
 * (GET /me, GET /me/coc). HR, the administrator and the Supervising AO read everyone's; only HR and the administrator
 * change them. /api/schedules: HR's weekly work schedules (HR and the administrator).
 */
import { Router } from 'express';
import {
  id,
  saveCocInput,
  saveCreditsInput,
  saveTardinessInput,
  saveWeekSchedulesInput,
  weekQuery,
} from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { deleteCoc, listCoc, saveCoc } from './coc.service';
import { listCredits, myCredits, saveCredits } from './credits.service';
import { saveWeekSchedules, weekSchedules } from './schedules.service';
import { deleteTardiness, listTardiness, saveTardiness } from './tardiness.service';

const canView = authorize('HR', 'ADMIN', 'SUPERVISING_AO');
const canManage = authorize('HR', 'ADMIN');

export const creditsRouter = Router();
creditsRouter.use(requireAuth, requireCsrf);

creditsRouter.get('/me', async (req, res) => {
  res.json(await myCredits(actorOf(req)));
});

/** Your own COC entries, with the date each lapses. */
creditsRouter.get('/me/coc', async (req, res) => {
  res.json(await listCoc(actorOf(req).employee.id));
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
