/*
 * GET /api/employees: HR and admin get everyone; the Regional Director gets a short list (no email or
 * salary) for naming an OIC. POST /api/employees and PUT /api/employees/:id: HR and admin.
 * POST /api/employees/:id/remove and /:id/restore: HR and admin (soft delete).
 * PUT /api/profile: anyone signed in, for their own name, position and salary.
 */
import { Router } from 'express';
import { id, saveEmployeeInput, saveMyProfileInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize, isHr } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import {
  listEmployees,
  listEmployeesForRd,
  removeEmployee,
  saveEmployee,
  saveMyProfile,
} from './employees.service';

export const employeesRouter = Router();
employeesRouter.use(requireAuth, requireCsrf);

employeesRouter.get('/', authorize('HR', 'ADMIN', 'REGIONAL_DIRECTOR'), async (req, res) => {
  const actor = actorOf(req);
  if (isHr(actor.employee)) {
    res.json(await listEmployees());
    return;
  }
  res.json(await listEmployeesForRd());
});

employeesRouter.post('/', authorize('HR', 'ADMIN'), async (req, res) => {
  const input = saveEmployeeInput.parse(req.body);
  res.json(await saveEmployee(actorOf(req), undefined, input));
});

employeesRouter.put('/:id', authorize('HR', 'ADMIN'), async (req, res) => {
  const input = saveEmployeeInput.parse(req.body);
  res.json(await saveEmployee(actorOf(req), id.parse(req.params.id), input));
});

/** Remove (soft delete) an account, or restore a removed one. */
employeesRouter.post('/:id/remove', authorize('HR', 'ADMIN'), async (req, res) => {
  res.json(await removeEmployee(actorOf(req), id.parse(req.params.id), false));
});

employeesRouter.post('/:id/restore', authorize('HR', 'ADMIN'), async (req, res) => {
  res.json(await removeEmployee(actorOf(req), id.parse(req.params.id), true));
});

export const profileRouter = Router();
profileRouter.use(requireAuth, requireCsrf);

profileRouter.put('/', async (req, res) => {
  const input = saveMyProfileInput.parse(req.body);
  res.json(await saveMyProfile(actorOf(req), input));
});
