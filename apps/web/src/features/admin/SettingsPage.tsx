/*
 * Settings (HR can look; only the administrator saves): the signing order and which section each
 * signatory signs, the CAO step, leave credits mode, pilot divisions, e-signing, editing own profile,
 * the form header and the HR notice address. A changed signing order applies to new applications only.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ROLE_LABELS, SECTIONS, SECTION_LABELS, type Section, type SettingsDto } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { useAuth } from '../auth/useAuth';
import { adminKeys, getDivisions, getSettings, saveSettings } from './admin.api';
import { useSave } from './useSave';
import { SetupShell } from './SetupShell';

export function SettingsPage() {
  const { me } = useAuth();
  const isAdmin = Boolean(me?.employee.roles.includes('ADMIN'));
  const settings = useQuery({ queryKey: adminKeys.settings, queryFn: getSettings });
  const divisions = useQuery({ queryKey: adminKeys.divisions, queryFn: getDivisions });
  const [draft, setDraft] = useState<SettingsDto | null>(null);
  const [saved, setSaved] = useState(false);
  const { mutation, fieldErrors } = useSave(adminKeys.settings, saveSettings, () => setSaved(true));
  const form = draft ?? settings.data;
  if (form === undefined) {
    return (
      <SetupShell>
        <ErrorNote error={settings.error} />
      </SetupShell>
    );
  }
  const set = (change: Partial<SettingsDto>) => {
    setSaved(false);
    setDraft({ ...form, ...change });
  };
  const moveStep = (index: number, by: number) => {
    const flow = [...form.signatoryFlow];
    const [step] = flow.splice(index, 1);
    if (step) {
      flow.splice(index + by, 0, step);
      set({ signatoryFlow: flow });
    }
  };
  const togglePilot = (id: string) =>
    set({
      pilotDivisionIds: form.pilotDivisionIds.includes(id)
        ? form.pilotDivisionIds.filter((d) => d !== id)
        : [...form.pilotDivisionIds, id],
    });

  return (
    <SetupShell>
      {!isAdmin && <p className="text-sm text-muted">Only the system administrator can change these.</p>}
      <form
        className="card card-pad flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate(form);
        }}
      >
        <fieldset disabled={!isAdmin} className="flex flex-col gap-5">
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Signing order</h2>
            <p className="text-xs text-muted">
              Applies to applications filed after you save; those already filed keep their order.
            </p>
            <ol className="flex flex-col gap-2">
              {form.signatoryFlow.map((step, index) => (
                <li
                  key={step.signatory}
                  className="grid items-end gap-2 rounded-md border border-line p-3 sm:grid-cols-[16rem_minmax(0,20rem)_auto_auto] sm:justify-start"
                >
                  <span className="text-sm font-medium sm:pb-2.5">
                    {index + 1}. {ROLE_LABELS[step.signatory]}
                  </span>
                  <SelectField
                    label="Signs section"
                    options={SECTIONS.map((s) => ({ value: s, label: SECTION_LABELS[s] }))}
                    value={step.section}
                    onChange={(e) =>
                      set({
                        signatoryFlow: form.signatoryFlow.map((s, i) =>
                          i === index ? { ...s, section: e.target.value as Section } : s,
                        ),
                      })
                    }
                  />
                  <Button
                    variant="secondary"
                    disabled={index === 0}
                    onClick={() => moveStep(index, -1)}
                    aria-label={`Move ${ROLE_LABELS[step.signatory]} up`}
                  >
                    Up
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={index === form.signatoryFlow.length - 1}
                    onClick={() => moveStep(index, 1)}
                    aria-label={`Move ${ROLE_LABELS[step.signatory]} down`}
                  >
                    Down
                  </Button>
                </li>
              ))}
            </ol>
            {fieldErrors.signatoryFlow && <p className="text-sm text-danger">{fieldErrors.signatoryFlow}</p>}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.caoRecommends}
                onChange={(e) => set({ caoRecommends: e.target.checked })}
              />
              The Chief Administrative Officer also recommends (7.B), before final approval
            </label>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Filing</h2>
            <SelectField
              label="Leave credits"
              options={[
                { value: 'LEAVE_CARD', label: 'Kept on the leave card (the Supervising AO writes 7.A)' },
                { value: 'TRACKED', label: 'Kept in this app' },
              ]}
              value={form.leaveCreditsMode}
              onChange={(e) => set({ leaveCreditsMode: e.target.value as SettingsDto['leaveCreditsMode'] })}
            />
            <fieldset className="flex flex-col gap-1 text-sm">
              <legend className="mb-1 font-medium">
                Pilot divisions (none ticked: everyone may file online)
              </legend>
              {(divisions.data ?? []).map((d) => (
                <label key={d.divisionId} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.pilotDivisionIds.includes(d.divisionId)}
                    onChange={() => togglePilot(d.divisionId)}
                  />
                  {d.name}
                </label>
              ))}
            </fieldset>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.esignEnabled}
                onChange={(e) => set({ esignEnabled: e.target.checked })}
              />
              Signatories may e-sign
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.profileSelfEdit}
                onChange={(e) => set({ profileSelfEdit: e.target.checked })}
              />
              Staff may correct their own name, position and salary
            </label>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">Form header and emails</h2>
            <TextField
              label="Agency name"
              value={form.agencyName}
              onChange={(e) => set({ agencyName: e.target.value })}
              error={fieldErrors.agencyName}
            />
            <TextField
              label="Agency address"
              value={form.agencyAddress}
              onChange={(e) => set({ agencyAddress: e.target.value })}
            />
            <TextField
              label="HR notice email"
              hint="Gets the 'ready for filing' emails. Leave empty to send them to everyone with the HR role."
              type="email"
              value={form.hrNotifyEmail}
              onChange={(e) => set({ hrNotifyEmail: e.target.value })}
              error={fieldErrors.hrNotifyEmail}
            />
          </section>
        </fieldset>
        <ErrorNote error={mutation.error} />
        {saved && (
          <p role="status" className="ok-text">
            Settings saved.
          </p>
        )}
        {isAdmin && (
          <div>
            <Button type="submit" disabled={mutation.isPending}>
              Save settings
            </Button>
          </div>
        )}
      </form>
    </SetupShell>
  );
}
