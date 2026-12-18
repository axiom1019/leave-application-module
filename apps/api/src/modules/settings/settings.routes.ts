/*
 * GET /api/settings (HR, admin) and PUT /api/settings (admin only).
 * GET /api/bootstrap: what every page needs when the app opens (settings, holidays, today's date).
 */
import { Router } from 'express';
import { manilaDate, settingsInput, type BootstrapDto } from '@leave/shared';
import { actorOf } from '../../lib/actor';
import { authorize } from '../../middleware/authorize';
import { requireCsrf } from '../../middleware/csrf';
import { requireAuth } from '../../middleware/requireAuth';
import { holidaysForBootstrap } from '../holidays/holidays.service';
import { readSettings, saveSettings } from './settings.service';

export const settingsRouter = Router();
settingsRouter.use(requireAuth, requireCsrf);

settingsRouter.get('/', authorize('ADMIN', 'VIEWER'), async (_req, res) => {
  res.json(await readSettings());
});

settingsRouter.put('/', authorize('ADMIN'), async (req, res) => {
  const input = settingsInput.parse(req.body);
  res.json(await saveSettings(actorOf(req), input));
});

export const bootstrapRouter = Router();

bootstrapRouter.get('/', requireAuth, async (_req, res) => {
  const body: BootstrapDto = {
    settings: await readSettings(),
    holidays: await holidaysForBootstrap(),
    today: manilaDate(Date.now()),
  };
  res.json(body);
});
