/*
 * /api/dtr: Daily Time Records. Anyone signed in reads their own month; HR and the administrator read
 * anyone's.
 */
import { Router } from 'express';
import { dtrQuery, id } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { monthDtr } from './dtr.service';

export const dtrRouter = Router();
dtrRouter.use(requireAuth, requireCsrf);

dtrRouter.get('/me', async (req, res) => {
  const { month } = dtrQuery.parse(req.query);
  res.json(await monthDtr(actorOf(req).employee.id, month));
});

dtrRouter.get('/:employeeId', authorize('HR', 'ADMIN'), async (req, res) => {
  const { month } = dtrQuery.parse(req.query);
  res.json(await monthDtr(id.parse(req.params.employeeId), month));
});
