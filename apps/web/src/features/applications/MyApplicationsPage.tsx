/*
 * The old "My applications" address. The list now sits on My leave (/), as in the GAS app, so this
 * address goes there.
 */
import { Navigate } from 'react-router-dom';

export function MyApplicationsPage() {
  return <Navigate to="/" replace />;
}
