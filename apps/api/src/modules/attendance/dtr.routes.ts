/*
 * /api/dtr: Daily Time Records. Anyone signed in reads and prints their own month; HR and the
 * administrator read and print anyone's. /form answers printable HTML, /pdf a PDF file.
 */
import { Router, type Response } from 'express';
import { dtrQuery, id } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { dtrForm, dtrPdf, monthDtr } from './dtr.service';

export const dtrRouter = Router();
dtrRouter.use(requireAuth, requireCsrf);

async function sendPdf(res: Response, employeeId: string, month: string) {
  const pdf = await dtrPdf(employeeId, month);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(pdf.fileName)}`);
  res.send(pdf.bytes);
}

dtrRouter.get('/me', async (req, res) => {
  res.json(await monthDtr(actorOf(req).employee.id, dtrQuery.parse(req.query).month));
});
dtrRouter.get('/me/form', async (req, res) => {
  res.json(await dtrForm(actorOf(req).employee.id, dtrQuery.parse(req.query).month));
});
dtrRouter.get('/me/pdf', async (req, res) => {
  await sendPdf(res, actorOf(req).employee.id, dtrQuery.parse(req.query).month);
});

const hr = authorize('HR', 'ADMIN');
dtrRouter.get('/:employeeId', hr, async (req, res) => {
  res.json(await monthDtr(id.parse(req.params.employeeId), dtrQuery.parse(req.query).month));
});
dtrRouter.get('/:employeeId/form', hr, async (req, res) => {
  res.json(await dtrForm(id.parse(req.params.employeeId), dtrQuery.parse(req.query).month));
});
dtrRouter.get('/:employeeId/pdf', hr, async (req, res) => {
  await sendPdf(res, id.parse(req.params.employeeId), dtrQuery.parse(req.query).month);
});
