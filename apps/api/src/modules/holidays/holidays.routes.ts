/*
 * GET /api/holidays (anyone signed in), POST /api/holidays { date, name } and
 * DELETE /api/holidays/:date (HR, admin).
 */
import { Router } from 'express';
import { isoDate, saveHolidayInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { isScheduleOfficer } from '@leave/shared';
import { allow } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { deleteHoliday, listHolidays, saveHoliday } from './holidays.service';

export const holidaysRouter = Router();
holidaysRouter.use(requireAuth, requireCsrf);

holidaysRouter.get('/', async (_req, res) => {
  res.json(await listHolidays());
});

holidaysRouter.post('/', allow(isScheduleOfficer), async (req, res) => {
  const input = saveHolidayInput.parse(req.body);
  res.json(await saveHoliday(actorOf(req), input.date, input.name));
});

holidaysRouter.delete('/:date', allow(isScheduleOfficer), async (req, res) => {
  const date = isoDate.parse(req.params.date);
  res.json(await deleteHoliday(actorOf(req), date));
});
