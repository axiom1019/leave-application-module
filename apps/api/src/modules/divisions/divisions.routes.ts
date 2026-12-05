/*
 * GET /api/divisions (anyone signed in), POST /api/divisions and PUT /api/divisions/:id (HR, admin).
 */
import { Router } from 'express';
import { id, saveDivisionInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { listDivisions, saveDivision } from './divisions.service';

export const divisionsRouter = Router();
divisionsRouter.use(requireAuth, requireCsrf);

divisionsRouter.get('/', async (_req, res) => {
  res.json(await listDivisions());
});

divisionsRouter.post('/', authorize('HR', 'ADMIN'), async (req, res) => {
  const input = saveDivisionInput.parse(req.body);
  res.json(await saveDivision(actorOf(req), undefined, input));
});

divisionsRouter.put('/:id', authorize('HR', 'ADMIN'), async (req, res) => {
  const input = saveDivisionInput.parse(req.body);
  res.json(await saveDivision(actorOf(req), id.parse(req.params.id), input));
});
