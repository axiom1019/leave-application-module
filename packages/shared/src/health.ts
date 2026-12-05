/*
 * GET /api/health: tells you the API is running and can reach the database. The web app's start page
 * shows it, so you can see all three parts (web, API, database) talking to each other.
 */

export interface HealthDto {
  /** 'degraded' when the API runs but the database can't be reached. */
  status: 'ok' | 'degraded';
  database: 'ok' | 'unavailable';
  app: string;
  environment: string;
  /** Server time in Manila, 'YYYY-MM-DD HH:mm'. */
  time: string;
}
