/*
 * /api/signatures/me: read or replace your own specimen signature (a PNG). Anyone signed in.
 */
import { Router } from 'express';
import { uploadSignatureInput } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { mySignature, uploadSignature } from './signatures.service';

export const signaturesRouter = Router();
signaturesRouter.use(requireAuth, requireCsrf);

signaturesRouter.get('/me', async (req, res) => {
  res.json(await mySignature(actorOf(req)));
});

signaturesRouter.put('/me', async (req, res) => {
  const input = uploadSignatureInput.parse(req.body);
  res.json(await uploadSignature(actorOf(req), input.pngBase64));
});
