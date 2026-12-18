/*
 * /api/calendar?month=YYYY-MM: the leave calendar. HR and the administrator; the Regional Director and the
 * Supervising AO may look too (it is their dashboard). Opening an application from it stays HR's.
 */
import { Router } from 'express';
import { calendarQuery } from '@leave/shared';
import { seesLeave } from '@leave/shared';
import { allow } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { leaveCalendar } from './calendar.service';

export const calendarRouter = Router();
calendarRouter.use(
  requireAuth,
  requireCsrf,
  allow((roles) => seesLeave(roles) || roles.has('REGIONAL_DIRECTOR') || roles.has('SUPERVISING_AO')),
);

calendarRouter.get('/', async (req, res) => {
  const { month } = calendarQuery.parse(req.query);
  res.json(await leaveCalendar(month));
});
