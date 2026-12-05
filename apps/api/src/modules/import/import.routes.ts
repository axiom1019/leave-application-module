/*
 * /api/import/staff: HR's "Import staff and credits" (preview with apply: false, then save with
 * apply: true). HR and the administrator only.
 */
import { Router } from 'express';
import { importStaffInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { importStaff } from './importStaff.service';

export const importRouter = Router();
importRouter.use(requireAuth, requireCsrf, authorize('HR', 'ADMIN'));

importRouter.post('/staff', async (req, res) => {
  const input = importStaffInput.parse(req.body);
  res.json(await importStaff(actorOf(req), input.rows, input.apply));
});
