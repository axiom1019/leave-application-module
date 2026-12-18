/*
 * /api/dtr: Daily Time Records. Anyone signed in reads and prints their own month; the DTR officer and
 * the viewer read and print anyone's, and only the DTR officer adds TO/LS for others. /form answers printable HTML, /pdf a PDF file.
 */
import { Router, type Response } from 'express';
import { dtrQuery, id, saveTravelMarkInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { isDtrOfficer, seesDtr } from '@leave/shared';
import { allow } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { dtrForm, dtrPdf, monthDtr } from './dtr.service';
import { addTravelMark, removeTravelMark } from './travel.service';

export const dtrRouter = Router();
dtrRouter.use(requireAuth, requireCsrf);

async function sendPdf(res: Response, employeeId: string, query: unknown) {
  const { month, half } = dtrQuery.parse(query);
  const pdf = await dtrPdf(employeeId, month, half);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(pdf.fileName)}`);
  res.send(pdf.bytes);
}

dtrRouter.get('/me', async (req, res) => {
  res.json(await monthDtr(actorOf(req).employee.id, dtrQuery.parse(req.query).month));
});
dtrRouter.get('/me/form', async (req, res) => {
  const { month, half } = dtrQuery.parse(req.query);
  res.json(await dtrForm(actorOf(req).employee.id, month, half));
});
dtrRouter.get('/me/pdf', async (req, res) => {
  await sendPdf(res, actorOf(req).employee.id, req.query);
});

dtrRouter.post('/me/marks', async (req, res) => {
  const actor = actorOf(req);
  res.status(201).json(await addTravelMark(actor, actor.employee.id, saveTravelMarkInput.parse(req.body)));
});
dtrRouter.delete('/marks/:markId', async (req, res) => {
  await removeTravelMark(actorOf(req), id.parse(req.params.markId));
  res.status(204).end();
});

const hr = allow(seesDtr);
dtrRouter.post('/:employeeId/marks', allow(isDtrOfficer), async (req, res) => {
  res
    .status(201)
    .json(
      await addTravelMark(actorOf(req), id.parse(req.params.employeeId), saveTravelMarkInput.parse(req.body)),
    );
});
dtrRouter.get('/:employeeId', hr, async (req, res) => {
  res.json(await monthDtr(id.parse(req.params.employeeId), dtrQuery.parse(req.query).month));
});
dtrRouter.get('/:employeeId/form', hr, async (req, res) => {
  const { month, half } = dtrQuery.parse(req.query);
  res.json(await dtrForm(id.parse(req.params.employeeId), month, half));
});
dtrRouter.get('/:employeeId/pdf', hr, async (req, res) => {
  await sendPdf(res, id.parse(req.params.employeeId), req.query);
});
