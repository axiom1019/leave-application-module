/*
 * /api/attendance: the biometric upload (preview with apply: false, then save with apply: true), the
 * list of past uploads, correcting a day's punches, the month summary and sending late and undertime to
 * leave credits. HR and the administrator only.
 */
import { Router } from 'express';
import {
  correctDayInput,
  dtrQuery,
  id,
  isoDate,
  sendTardinessInput,
  uploadAttendanceInput,
} from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { isDtrOfficer, seesDtr } from '@leave/shared';
import { allow } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { listUploads, uploadAttendance } from './attendance.service';
import { attendanceSummary, correctDay, sendTardiness } from './hrTools.service';

/** The upload takes up to 5 MB (app.ts), so it is named here. */
export const ATTENDANCE_UPLOAD_PATH = '/api/attendance/upload';

export const attendanceRouter = Router();
attendanceRouter.use(requireAuth, requireCsrf, allow(seesDtr));
// The DTR officer changes; the viewer only looks (Ace, 2026-12-18).
const officer = allow(isDtrOfficer);

attendanceRouter.post('/upload', officer, async (req, res) => {
  res.json(await uploadAttendance(actorOf(req), uploadAttendanceInput.parse(req.body)));
});

attendanceRouter.get('/uploads', async (_req, res) => {
  res.json(await listUploads());
});

attendanceRouter.put('/days/:employeeId/:date', officer, async (req, res) => {
  await correctDay(
    actorOf(req),
    id.parse(req.params.employeeId),
    isoDate.parse(req.params.date),
    correctDayInput.parse(req.body),
  );
  res.status(204).end();
});

attendanceRouter.get('/summary', async (req, res) => {
  res.json(await attendanceSummary(dtrQuery.parse(req.query).month));
});

attendanceRouter.post('/tardiness', officer, async (req, res) => {
  res.json(await sendTardiness(actorOf(req), sendTardinessInput.parse(req.body).month));
});
