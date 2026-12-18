/*
 * GET /api/audit?entityId=&limit= (HR, admin): the audit log, newest first, like the GAS app's
 * "Audit log" tab (api_audit). Read only: nothing in the app changes or deletes these rows.
 */
import { Router } from 'express';
import { auditQuery } from '@leave/shared';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { listAudit } from './audit.list';

export const auditRouter = Router();
auditRouter.use(requireAuth, requireCsrf, authorize('ADMIN', 'VIEWER'));

auditRouter.get('/', async (req, res) => {
  const query = auditQuery.parse(req.query);
  res.json(await listAudit(query.entityId, query.limit));
});
