/*
 * /api/calendar?month=YYYY-MM: the leave calendar. HR and the administrator; the Regional Director may
 * look too (opening an application from it stays HR's).
 */
import { Router } from 'express';
import { calendarQuery } from '@leave/shared';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { leaveCalendar } from './calendar.service';

export const calendarRouter = Router();
calendarRouter.use(requireAuth, requireCsrf, authorize('HR', 'ADMIN', 'REGIONAL_DIRECTOR'));

calendarRouter.get('/', async (req, res) => {
  const { month } = calendarQuery.parse(req.query);
  res.json(await leaveCalendar(month));
});
