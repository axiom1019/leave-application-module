/*
 * GET /api/health: tells you the API is running. The web app's start page shows it, so you can see
 * both halves of the app talking to each other. A database check joins it in Phase 2.
 */

export interface HealthDto {
  status: 'ok';
  app: string;
  environment: string;
  /** Server time in Manila, 'YYYY-MM-DD HH:mm'. */
  time: string;
}
