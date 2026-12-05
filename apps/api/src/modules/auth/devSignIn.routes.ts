/*
 * DEVELOPMENT ONLY: sign in as one of the seeded test people (staff, cos, chief, ao, cao, rd, oic, hr,
 * admin) without Google or email, like the GAS app's ?as=staff. Two locks keep it out of production:
 * app.ts only adds these routes when NODE_ENV is development or test, and each handler refuses production too.
 */
import { Router } from 'express';
import { devSignInInput, fullName, type DevPersonDto } from '@leave/shared';
import { TEST_PEOPLE } from '../../../../../prisma/seedData';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { writeAudit } from '../audit/audit.service';
import { findEmployeeByEmail } from './auth.queries';
import { sessionDto } from './auth.routes';
import { setSessionCookie, startSession } from './session';

export const devSignInRouter = Router();

/** The second lock: even if the routes were somehow added in production, they do nothing there. */
function refuseInProduction(): void {
  if (env.NODE_ENV === 'production') {
    throw new AppError('NOT_FOUND', 'There is no such address in the API.');
  }
}

devSignInRouter.get('/people', (_req, res) => {
  refuseInProduction();
  const people: DevPersonDto[] = TEST_PEOPLE.map((person) => ({
    key: person.key,
    name: fullName({ firstName: person.firstName, middleName: '', lastName: person.lastName }),
    roles: person.roles,
  }));
  res.json(people);
});

devSignInRouter.post('/sign-in-as', async (req, res) => {
  refuseInProduction();
  const input = devSignInInput.parse(req.body);
  const person = TEST_PEOPLE.find((candidate) => candidate.key === input.key);
  if (person === undefined) {
    throw new AppError('NOT_FOUND', 'There is no test person with that key. Run npm run db:seed.');
  }
  const employee = await findEmployeeByEmail(person.email);
  if (employee === null || !employee.isActive) {
    throw new AppError('NOT_FOUND', 'That test person is not in the database. Run npm run db:seed.');
  }
  const session = await startSession(employee.id, req);
  await writeAudit(req, {
    actorId: employee.id,
    actorEmail: employee.email,
    action: 'SIGN_IN_DEV',
    entityId: employee.id,
  });
  setSessionCookie(res, session);
  res.json(await sessionDto({ employee, csrfToken: session.csrfToken }));
});
