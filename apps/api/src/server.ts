/*
 * Starts the API. `npm run dev:api` runs this file and restarts it whenever you save a change.
 * It also shuts down cleanly when you press Ctrl+C or Docker stops the container.
 */
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { closePdfBrowser } from './modules/printout/pdf.service';
import { parseAdminEmails, registerAdministrators } from './modules/setup/administrators';

const app = createApp();

// The administrators from ADMIN_EMAILS, so a brand-new database has someone who can sign in.
registerAdministrators(prisma, parseAdminEmails(env.ADMIN_EMAILS))
  .then(
    (added) =>
      added.length > 0 && logger.info(`Registered ${added.length} administrator(s) from ADMIN_EMAILS`),
  )
  .catch((error: unknown) =>
    logger.error({ err: error }, 'Could not register the ADMIN_EMAILS administrators'),
  );

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(`API listening on http://${env.HOST}:${env.PORT}`);
});

function shutDown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  server.close(() => {
    // The PDF browser (if one was started) goes too.
    void closePdfBrowser().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutDown('SIGINT'));
process.on('SIGTERM', () => shutDown('SIGTERM'));
