/*
 * The first page after sign-in ("/"): the leave calendar for ADMIN, the Supervising AO and the Regional
 * Director (their dashboard), My leave for everyone else. My leave is also at /mine for everyone.
 */
import { calendarIsHome } from '../../components/layout/menu';
import { useAuth } from '../auth/useAuth';
import { LeaveCalendarPage } from '../calendar/LeaveCalendarPage';
import { HomePage } from './HomePage';

export function StartPage() {
  const { me } = useAuth();
  if (me === null) {
    return null;
  }
  return calendarIsHome(me) ? <LeaveCalendarPage /> : <HomePage />;
}
