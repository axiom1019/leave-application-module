/*
 * One person's leave credits (HR, administrator, Supervising AO). HR and the administrator may also
 * enter the leave card balance, record or deduct COC, and record late/undertime; the Supervising AO
 * only looks (the API refuses their changes too).
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatLongDate, managesLeaveOf, manilaDate, roleSet, type SaveCreditsInput } from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { Modal } from '../../components/ui/Modal';
import { TextField } from '../../components/ui/TextField';
import { useSave } from '../admin/useSave';
import { useAuth } from '../auth/useAuth';
import { CocCertificates } from './CocCertificates';
import { CocPanel } from './CocPanel';
import { creditKeys, getCredits, saveCredits } from './credits.api';
import { CreditHistory } from './CreditHistory';
import { CreditsLines } from './CreditsLines';
import { TardinessPanel } from './TardinessPanel';

export function PersonCreditsPage() {
  const { id = '' } = useParams();
  const { me } = useAuth();
  const list = useQuery({ queryKey: creditKeys.list, queryFn: getCredits });
  const credits = list.data?.find((row) => row.employeeId === id);
  // Only the leave officer for the person's group changes their credits (Ace, 2026-12-18).
  const canManage =
    credits !== undefined && managesLeaveOf(roleSet(me?.employee.roles ?? []), credits.employmentType);
  const [card, setCard] = useState<SaveCreditsInput | null>(null);
  const close = () => setCard(null);
  const { mutation, fieldErrors } = useSave(
    creditKeys.all,
    (input: SaveCreditsInput) => saveCredits(id, input),
    close,
  );

  return (
    <AppShell title={credits?.employeeName ?? 'Leave credits'}>
      <Link to="/hr/credits" className="text-sm text-brand hover:underline">
        ← All leave credits
      </Link>
      <ErrorNote error={list.error} />
      {credits === undefined ? (
        <p className="text-sm text-muted">{list.isPending ? 'Loading…' : 'Not found.'}</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {credits.divisionName} · {credits.employmentType === 'COS' ? 'Contract of service' : 'Regular'}
          </p>
          {credits.employmentType !== 'COS' && (
            <div className="card p-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                {credits.asOf === ''
                  ? 'No leave card balance entered yet.'
                  : `Leave card: VL ${credits.vlBalance}, SL ${credits.slBalance} as of ${formatLongDate(credits.asOf)}`}
              </p>
              {canManage && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    setCard({
                      asOf: credits.asOf || manilaDate(Date.now()),
                      vlBalance: credits.vlBalance,
                      slBalance: credits.slBalance,
                      splLeft: credits.splLeft,
                      flLeft: credits.flLeft,
                      wellnessLeft: credits.wellnessLeft,
                    })
                  }
                >
                  Enter leave card balance
                </Button>
              )}
            </div>
          )}
          <CreditsLines credits={credits} />
          <CreditHistory employeeId={id} />
          <CocPanel employeeId={id} canManage={canManage} />
          <CocCertificates employeeId={id} />
          {credits.employmentType !== 'COS' && <TardinessPanel employeeId={id} canManage={canManage} />}
        </>
      )}

      <Modal title="Leave card balance" open={card !== null} onClose={close}>
        {card && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              mutation.mutate(card);
            }}
          >
            <TextField
              label="As of"
              type="date"
              required
              value={card.asOf}
              onChange={(e) => setCard({ ...card, asOf: e.target.value })}
              error={fieldErrors.asOf}
              hint="The date of the last entry on the leave card"
            />
            <TextField
              label="Vacation leave balance"
              type="number"
              step="0.001"
              min="0"
              required
              value={card.vlBalance}
              onChange={(e) => setCard({ ...card, vlBalance: Number(e.target.value) })}
              error={fieldErrors.vlBalance}
            />
            <TextField
              label="Sick leave balance"
              type="number"
              step="0.001"
              min="0"
              required
              value={card.slBalance}
              onChange={(e) => setCard({ ...card, slBalance: Number(e.target.value) })}
              error={fieldErrors.slBalance}
            />
            <p className="text-sm text-muted">
              Left on the same date, for that year only. Leave blank to count the full yearly allowance.
            </p>
            {(
              [
                ['splLeft', 'Special privilege leave left', 3],
                ['flLeft', 'Forced leave left', 5],
                ['wellnessLeft', 'Wellness leave left', 5],
              ] as const
            ).map(([key, label, max]) => (
              <TextField
                key={key}
                label={label}
                type="number"
                step="0.5"
                min="0"
                max={max}
                value={card[key] ?? ''}
                onChange={(e) =>
                  setCard({ ...card, [key]: e.target.value === '' ? null : Number(e.target.value) })
                }
                error={fieldErrors[key]}
              />
            ))}
            <ErrorNote error={mutation.error} />
            <div className="flex justify-end">
              <Button type="submit" disabled={mutation.isPending}>
                Save leave card balance
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
