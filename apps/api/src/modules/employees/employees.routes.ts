/*
 * GET /api/employees: everyone with an office role gets everyone (the person pickers); emails and
 * salaries are left out for the viewer, and the Regional Director gets a short list for naming an OIC.
 * POST /api/employees, PUT /api/employees/:id, /:id/remove and /:id/restore: the system administrator
 * only (Ace, 2026-12-18).
 * PUT /api/profile: anyone signed in, for their own name, position and salary.
 */
import { Router } from 'express';
import { id, saveEmployeeInput, saveMyProfileInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { hasOfficeRole, seesPrivateDetails } from '@leave/shared';
import { allow, authorize, rolesOf } from '../../middleware/authorize';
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

employeesRouter.get(
  '/',
  allow((roles) => hasOfficeRole(roles) || roles.has('SUPERVISING_AO') || roles.has('REGIONAL_DIRECTOR')),
  async (req, res) => {
    const roles = rolesOf(actorOf(req).employee);
    if (!hasOfficeRole(roles) && !roles.has('SUPERVISING_AO')) {
      res.json(await listEmployeesForRd());
      return;
    }
    const people = await listEmployees();
    res.json(seesPrivateDetails(roles) ? people : people.map((p) => ({ ...p, email: '', salary: '' })));
  },
);

employeesRouter.post('/', authorize('ADMIN'), async (req, res) => {
  const input = saveEmployeeInput.parse(req.body);
  res.json(await saveEmployee(actorOf(req), undefined, input));
});

employeesRouter.put('/:id', authorize('ADMIN'), async (req, res) => {
  const input = saveEmployeeInput.parse(req.body);
  res.json(await saveEmployee(actorOf(req), id.parse(req.params.id), input));
});

/** Remove (soft delete) an account, or restore a removed one. */
employeesRouter.post('/:id/remove', authorize('ADMIN'), async (req, res) => {
  res.json(await removeEmployee(actorOf(req), id.parse(req.params.id), false));
});

employeesRouter.post('/:id/restore', authorize('ADMIN'), async (req, res) => {
  res.json(await removeEmployee(actorOf(req), id.parse(req.params.id), true));
});

export const profileRouter = Router();
profileRouter.use(requireAuth, requireCsrf);

profileRouter.put('/', async (req, res) => {
  const input = saveMyProfileInput.parse(req.body);
  res.json(await saveMyProfile(actorOf(req), input));
});
