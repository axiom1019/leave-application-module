/*
 * Wrap any page that needs a signed-in person in <ProtectedRoute>. While it asks the server who is
 * signed in it shows "Loading…"; if nobody is, it sends the browser to /login and remembers where the
 * person was going, so they land back there after signing in.
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './useAuth';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { me, session } = useAuth();
  const location = useLocation();

  if (session.isPending) {
    return (
      <p className="p-6 text-sm text-muted" role="status">
        Loading…
      </p>
    );
  }
  if (me === null) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}
