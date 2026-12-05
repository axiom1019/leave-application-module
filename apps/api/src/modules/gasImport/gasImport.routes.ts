/*
 * /api/admin/import-gas: the administrator's "Import from GAS" page sends the export file's JSON here.
 * Same service as `npm run import:gas`. The body may be large (app.ts allows 50 MB on this path only).
 */
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { requestIdOf } from '../../lib/requestId';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { importGasExport } from './gasImport.service';

export const GAS_IMPORT_PATH = '/api/admin/import-gas';

export const gasImportRouter = Router();
gasImportRouter.use(requireAuth, requireCsrf, authorize('ADMIN'));

gasImportRouter.post('/', async (req, res) => {
  const actor = actorOf(req);
  const report = await importGasExport(req.body, {
    actorId: actor.employee.id,
    actorEmail: actor.employee.email,
    requestId: requestIdOf(req),
  });
  res.json(report);
});
