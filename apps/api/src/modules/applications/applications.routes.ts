/*
 * /api/applications: file leave, read it, sign it, and HR's filing. Every route needs a signed-in
 * person; the rules about who may do what live in the services (a person who may not see an
 * application gets "not found").
 */
import { Router } from 'express';
import {
  cancelInput,
  centralOfficeInput,
  fileApplicationInput,
  fileLeaveInput,
  id,
  listApplicationsInput,
  recordPaperInput,
  signInput,
} from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { isLeaveOfficer, seesLeave } from '@leave/shared';
import { allow } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { archivePdf, formFor, pdfFor } from '../printout/printout.service';
import { fileLeave } from './filing.service';
import { fileApplication, recordCentralOffice } from './hrFiling.service';
import { getApplication, inbox, listAll, myApplications } from './lists.service';
import { cancel, recordPaper, sign, withdraw } from './workflow.service';

export const applicationsRouter = Router();
applicationsRouter.use(requireAuth, requireCsrf);

applicationsRouter.get('/mine', async (req, res) => {
  res.json(await myApplications(actorOf(req)));
});

applicationsRouter.get('/inbox', async (req, res) => {
  res.json(await inbox(actorOf(req)));
});

applicationsRouter.get('/', allow(seesLeave), async (req, res) => {
  const filters = listApplicationsInput.parse(req.query);
  res.json(await listAll(actorOf(req), filters));
});

applicationsRouter.get('/:id', async (req, res) => {
  res.json(await getApplication(actorOf(req), id.parse(req.params.id)));
});

applicationsRouter.post('/', async (req, res) => {
  const input = fileLeaveInput.parse(req.body);
  res.status(201).json(await fileLeave(actorOf(req), input));
});

applicationsRouter.post('/:id/sign', async (req, res) => {
  const input = signInput.parse(req.body);
  res.json(await sign(actorOf(req), id.parse(req.params.id), input));
});

applicationsRouter.post('/:id/paper-signature', allow(isLeaveOfficer), async (req, res) => {
  const input = recordPaperInput.parse(req.body);
  res.json(await recordPaper(actorOf(req), id.parse(req.params.id), input));
});

applicationsRouter.post('/:id/withdraw', async (req, res) => {
  res.json(await withdraw(actorOf(req), id.parse(req.params.id)));
});

applicationsRouter.post('/:id/cancel', async (req, res) => {
  const input = cancelInput.parse(req.body ?? {});
  res.json(await cancel(actorOf(req), id.parse(req.params.id), input.reason));
});

applicationsRouter.post('/:id/file', allow(isLeaveOfficer), async (req, res) => {
  const input = fileApplicationInput.parse(req.body ?? {});
  const applicationId = id.parse(req.params.id);
  const filed = await fileApplication(actorOf(req), applicationId, input.remarks);
  // The final PDF (with every signature recorded) is archived in storage, as the GAS app did in Drive.
  await archivePdf(applicationId);
  res.json(filed);
});

/** The printable form (CSC Form No. 6, or the wellness form for COS wellness leave) as HTML. */
applicationsRouter.get('/:id/form', async (req, res) => {
  res.json(await formFor(actorOf(req), id.parse(req.params.id)));
});

/** The same form as a PDF download. */
applicationsRouter.get('/:id/pdf', async (req, res) => {
  const pdf = await pdfFor(actorOf(req), id.parse(req.params.id));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(pdf.fileName)}`);
  res.send(pdf.bytes);
});

applicationsRouter.post('/:id/central-office', allow(isLeaveOfficer), async (req, res) => {
  const input = centralOfficeInput.parse(req.body);
  res.json(await recordCentralOffice(actorOf(req), id.parse(req.params.id), input.decision, input.remarks));
});
