/*
 * GET /api/oic (RD, admin, HR). POST /api/oic and DELETE /api/oic/:id (RD, admin): only they may
 * name who signs for the Regional Director.
 */
import { Router } from 'express';
import { id, saveOicInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { isLeaveOfficer } from '@leave/shared';
import { allow, authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { deleteOic, listOic, saveOic } from './oic.service';

export const oicRouter = Router();
oicRouter.use(requireAuth, requireCsrf);

oicRouter.get(
  '/',
  allow((roles) => roles.has('REGIONAL_DIRECTOR') || roles.has('VIEWER') || isLeaveOfficer(roles)),
  async (_req, res) => {
    res.json(await listOic());
  },
);

oicRouter.post('/', authorize('REGIONAL_DIRECTOR', 'ADMIN'), async (req, res) => {
  const input = saveOicInput.parse(req.body);
  res.json(await saveOic(actorOf(req), input));
});

oicRouter.delete('/:id', authorize('REGIONAL_DIRECTOR', 'ADMIN'), async (req, res) => {
  res.json(await deleteOic(actorOf(req), id.parse(req.params.id)));
});
