/*
 * /api/records: 201 files. /me is anyone's own; everything about someone else is for the 201 file
 * officer and the administrator. People fill in their own personal details; the service record,
 * eligibility and scanned papers are the officer's. A document's file goes to its owner or the officer.
 */
import express, { Router } from 'express';
import {
  id,
  isRecordsOfficer,
  saveEligibilityInput,
  savePersonalInput,
  saveServiceEntryInput,
  uploadDocumentInput,
} from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { allow } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { refuseNullCharacters } from '../../middleware/nullCharacters';
import { requireAuth } from '../../middleware/requireAuth';
import { documentFile, removeDocument, uploadDocument } from './documents.service';
import {
  getRecord,
  listRecords,
  removeEligibility,
  removeServiceEntry,
  saveEligibility,
  saveOwnPersonal,
  savePersonal,
  saveServiceEntry,
} from './records.service';

/** app.ts leaves these bodies unread, so a big file is only accepted from someone allowed to send it. */
export const DOCUMENT_UPLOAD_PATH = /^\/api\/records\/[^/]+\/documents\/?$/i;

export const recordsRouter = Router();
recordsRouter.use(requireAuth, requireCsrf, (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
const officer = allow(isRecordsOfficer);

recordsRouter.get('/', officer, async (_req, res) => {
  res.json(await listRecords());
});

recordsRouter.get('/me', async (req, res) => {
  const actor = actorOf(req);
  res.json(await getRecord(actor, actor.employee.id));
});
recordsRouter.put('/me/personal', async (req, res) => {
  await saveOwnPersonal(actorOf(req), savePersonalInput.parse(req.body));
  res.status(204).end();
});

recordsRouter.get('/documents/:documentId/file', async (req, res) => {
  const file = await documentFile(actorOf(req), id.parse(req.params.documentId));
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
  res.send(file.bytes);
});
recordsRouter.delete('/documents/:documentId', officer, async (req, res) => {
  await removeDocument(actorOf(req), id.parse(req.params.documentId));
  res.status(204).end();
});

recordsRouter.get('/:employeeId', officer, async (req, res) => {
  res.json(await getRecord(actorOf(req), id.parse(req.params.employeeId)));
});
recordsRouter.put('/:employeeId/personal', officer, async (req, res) => {
  await savePersonal(actorOf(req), id.parse(req.params.employeeId), savePersonalInput.parse(req.body));
  res.status(204).end();
});

recordsRouter.post('/:employeeId/service', officer, async (req, res) => {
  const input = saveServiceEntryInput.parse(req.body);
  await saveServiceEntry(actorOf(req), id.parse(req.params.employeeId), undefined, input);
  res.status(204).end();
});
recordsRouter.put('/:employeeId/service/:entryId', officer, async (req, res) => {
  const input = saveServiceEntryInput.parse(req.body);
  await saveServiceEntry(actorOf(req), id.parse(req.params.employeeId), id.parse(req.params.entryId), input);
  res.status(204).end();
});
recordsRouter.delete('/:employeeId/service/:entryId', officer, async (req, res) => {
  await removeServiceEntry(actorOf(req), id.parse(req.params.employeeId), id.parse(req.params.entryId));
  res.status(204).end();
});

recordsRouter.post('/:employeeId/eligibilities', officer, async (req, res) => {
  const input = saveEligibilityInput.parse(req.body);
  await saveEligibility(actorOf(req), id.parse(req.params.employeeId), undefined, input);
  res.status(204).end();
});
recordsRouter.put('/:employeeId/eligibilities/:eligibilityId', officer, async (req, res) => {
  const input = saveEligibilityInput.parse(req.body);
  await saveEligibility(
    actorOf(req),
    id.parse(req.params.employeeId),
    id.parse(req.params.eligibilityId),
    input,
  );
  res.status(204).end();
});
recordsRouter.delete('/:employeeId/eligibilities/:eligibilityId', officer, async (req, res) => {
  await removeEligibility(actorOf(req), id.parse(req.params.employeeId), id.parse(req.params.eligibilityId));
  res.status(204).end();
});

// 10 MB of file is about 13.4 MB of base64.
recordsRouter.post(
  '/:employeeId/documents',
  officer,
  express.json({ limit: '14mb' }),
  refuseNullCharacters,
  async (req, res) => {
    const input = uploadDocumentInput.parse(req.body);
    await uploadDocument(actorOf(req), id.parse(req.params.employeeId), input);
    res.status(204).end();
  },
);
