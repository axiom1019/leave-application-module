/*
 * What requireAuth attaches to a request once the session cookie checks out: the session and the
 * signed-in employee (with their division). Routes read it as req.auth.
 */
import type { Division, Employee } from '@prisma/client';

export type EmployeeWithDivision = Employee & { division: Division };

export interface AuthContext {
  sessionId: string;
  csrfToken: string;
  employee: EmployeeWithDivision;
}

// Lets every route read req.auth with the right type.
declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}
