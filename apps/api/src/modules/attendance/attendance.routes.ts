/*
 * /api/attendance: the biometric upload (preview with apply: false, then save with apply: true) and
 * the list of past uploads. HR and the administrator only.
 */
import { Router } from 'express';
import { uploadAttendanceInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { listUploads, uploadAttendance } from './attendance.service';

/** The upload takes up to 5 MB (app.ts), so it is named here. */
export const ATTENDANCE_UPLOAD_PATH = '/api/attendance/upload';

export const attendanceRouter = Router();
attendanceRouter.use(requireAuth, requireCsrf, authorize('HR', 'ADMIN'));

attendanceRouter.post('/upload', async (req, res) => {
  res.json(await uploadAttendance(actorOf(req), uploadAttendanceInput.parse(req.body)));
});

attendanceRouter.get('/uploads', async (_req, res) => {
  res.json(await listUploads());
});
