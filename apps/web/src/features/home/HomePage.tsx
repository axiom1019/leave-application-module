/*
 * My leave, the GAS app's first page: a File leave button, anything waiting for the person's action,
 * their leave credits with the transaction details (earned, deducted, leave applied), and their applications (each opens its page, where it can be printed,
 * followed or cancelled).
 */
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { Loading } from '../../components/ui/Loading';
import { AppList } from '../applications/AppList';
import { applicationKeys, getMine } from '../applications/applications.api';
import { useAuth } from '../auth/useAuth';
import { CreditHistory } from '../credits/CreditHistory';
import { CreditsLines, creditsCaption } from '../credits/CreditsLines';
import { creditKeys, getMyCredits } from '../credits/credits.api';

export function HomePage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const mine = useQuery({ queryKey: [...applicationKeys.all, 'mine'], queryFn: getMine });
  const credits = useQuery({ queryKey: creditKeys.mine, queryFn: getMyCredits });
  if (me === null) {
    return null;
  }
  const waiting = me.inboxCount;

  return (
    <AppShell
      title="My leave"
      description={`Hello, ${me.employee.firstName}. File leave, print the form for signing, and follow its status.`}
      actions={
        <button
          type="button"
          className="btn primary big"
          onClick={() => navigate('/file')}
          disabled={!me.canFile}
        >
          <Plus size={16} aria-hidden="true" />
          File leave
        </button>
      }
    >
      {!me.canFile && <div className="notice">{me.cannotFileReason}</div>}
      {me.isOicToday && <div className="notice info">You are the OIC Regional Director today.</div>}
      {waiting > 0 && (
        <div className="notice info">
          <Link to="/inbox" className="font-medium">
            {waiting} application{waiting === 1 ? ' is' : 's are'} waiting for your action.
          </Link>
        </div>
      )}

      <div className="section-title">My leave credits</div>
      {credits.data ? (
        <div>
          <CreditsLines credits={credits.data} />
          <p className="mt-2 text-[0.8125rem] text-ink-2">
            {creditsCaption(credits.data)} Leave on hold is filed but not yet approved.{' '}
            <Link to="/credits">See my COC and when each lapses</Link>.
          </p>
        </div>
      ) : (
        <Loading error={credits.error} />
      )}

      <CreditHistory employeeId={me.employee.employeeId} mine />

      <div className="section-title mt-2">My applications</div>
      <div className="card">
        {mine.data ? (
          <AppList
            items={mine.data}
            empty="You have not filed leave here yet."
            emptyAction={
              me.canFile && (
                <Link to="/file" className="btn primary">
                  File leave
                </Link>
              )
            }
          />
        ) : (
          <Loading error={mine.error} />
        )}
      </div>
    </AppShell>
  );
}
