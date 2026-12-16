/*
 * "File leave": CSC Form No. 6 laid out as the GAS app's File leave window. Items 1–5 come from the
 * person's record; 6.A type (with what is left), 6.B details, 6.C dates on a calendar (working days
 * counted as you pick, half days ticked), 6.D commutation, and the privacy notice to agree to.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  COC_RULES,
  formatLongDate,
  isWorkday,
  leaveDays,
  leaveForm,
  ROLE_LABELS,
  scheduleOn,
  WORK_SCHEDULE_INFO,
  type LeaveDetails,
  type LeaveForm,
  type LeaveTypeCode,
} from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Loading } from '../../components/ui/Loading';
import { ApiError } from '../../lib/api';
import { adminKeys, getBootstrap } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';
import { creditKeys, getMyCredits } from '../credits/credits.api';
import { applicationKeys, fileLeave } from './applications.api';
import { DatesSection } from './DatesSection';
import { LeaveDetailsFields } from './LeaveDetailsFields';
import { LeaveTypeChoices } from './LeaveTypeChoices';
import { PrivacyAgree } from './PrivacyAgree';

export function FileLeavePage() {
  const { me, session } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const boot = useQuery({ queryKey: adminKeys.bootstrap, queryFn: getBootstrap });
  const credits = useQuery({ queryKey: creditKeys.mine, queryFn: getMyCredits });
  // One key per form: if "File" is pressed twice, the server files it only once.
  const key = useRef(crypto.randomUUID());
  const [type, setType] = useState<LeaveTypeCode | ''>('');
  const [other, setOther] = useState('');
  const [details, setDetails] = useState<LeaveDetails>({});
  const [dates, setDates] = useState<string[]>([]);
  const [commutation, setCommutation] = useState<'REQUESTED' | 'NOT_REQUESTED'>('NOT_REQUESTED');
  const [agree, setAgree] = useState(false);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const holidays = useMemo(
    () => new Map((boot.data?.holidays ?? []).map((h) => [h.date, h.name])),
    [boot.data],
  );

  const submit = useMutation({
    mutationFn: (form: LeaveForm) => fileLeave({ idempotencyKey: key.current, form }),
    onSuccess: async (app) => {
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      await queryClient.invalidateQueries({ queryKey: creditKeys.mine });
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      navigate(`/applications/${app.applicationId}`, { state: { justFiled: true } });
    },
  });

  if (me === null) {
    return null;
  }
  const head = { title: 'File leave', description: 'Application for Leave (CSC Form No. 6, Revised 2020)' };
  if (!me.canFile) {
    return (
      <AppShell {...head}>
        <div className="notice">{me.cannotFileReason}</div>
      </AppShell>
    );
  }
  if (!boot.data) {
    return (
      <AppShell {...head}>
        <Loading error={boot.error} />
      </AppShell>
    );
  }
  const e = me.employee;
  const changes = me.scheduleChanges;
  const holidaySet = new Set(holidays.keys());
  const workDates = leaveDays(dates, holidaySet, e.workSchedule, changes).workDates;
  const halfDays = (details.halfDays ?? []).filter((d) => workDates.includes(d));
  const days = leaveDays(dates, holidaySet, e.workSchedule, changes, halfDays);
  const sched = WORK_SCHEDULE_INFO[scheduleOn(e.workSchedule, changes, dates[0] ?? boot.data.today)];
  const blocks = `CTO is taken in blocks of ${sched.hours / 2} (half day) or ${sched.hours} (whole day) hours, at most ${COC_RULES.maxCtoDays} working days at a time.`;
  const hoursHint = days.workingDays
    ? `Up to ${days.hours} hours for the ${days.workingDays} working day${days.workingDays === 1 ? '' : 's'} you picked (${sched.hours}-hour days). ${blocks}`
    : `Your workday is ${sched.hours} hours. Pick the dates below. ${blocks}`;

  const errors: Record<string, string> = { ...localErrors };
  if (submit.error instanceof ApiError) {
    for (const field of submit.error.fields) {
      errors[field.path] ??= field.message;
    }
  }
  const send = () => {
    const form = {
      leaveType: type as LeaveTypeCode,
      leaveTypeOther: other || undefined,
      details: { ...details, halfDays: halfDays.length ? halfDays : undefined },
      dates,
      commutation,
    };
    const errs: Record<string, string> = {};
    if (!type) {
      errs.leaveType = 'Choose the type of leave';
    }
    const local = leaveForm.safeParse(form);
    if (!local.success) {
      for (const issue of local.error.issues) {
        errs[issue.path.join('.')] ??= issue.message;
      }
    }
    if (!agree) {
      errs.agree = 'Please confirm you have read the privacy notice';
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length === 0) {
      submit.mutate(form);
    }
  };
  const formError = Object.keys(localErrors).length
    ? 'Please check the highlighted items.'
    : submit.error?.message;
  const firstSigner = boot.data.settings.signatoryFlow[0]?.signatory ?? 'DIVISION_CHIEF';

  return (
    <AppShell {...head}>
      <div className="card card-pad flex flex-col gap-4">
        {formError && (
          <div className="form-err" role="alert">
            {formError}
          </div>
        )}
        <div>
          <div className="readonly-grid" aria-label="Items 1 to 5, from your record">
            <div>
              <span>1. Office/Department</span>
              <b>{e.divisionName}</b>
            </div>
            <div>
              <span>2. Name</span>
              <b>
                {e.lastName}, {e.firstName} {e.middleName}
              </b>
            </div>
            <div>
              <span>3. Date of filing</span>
              <b>{formatLongDate(boot.data.today)}</b>
            </div>
            <div>
              <span>4. Position · 5. Salary</span>
              <b>
                {e.position || 'Position not set yet (add it under My profile)'}
                {e.salary ? ` · ${e.salary}` : ''}
              </b>
            </div>
          </div>
          <p className="mt-2 text-[0.8125rem] text-ink-2">
            {boot.data.settings.profileSelfEdit
              ? 'If any of these is wrong, correct it under My profile before filing (ask HR for the office/division).'
              : 'If any of these is wrong, ask HR to correct your record before filing.'}
          </p>
        </div>
        <LeaveTypeChoices
          employee={e}
          credits={credits.data}
          type={type}
          onType={(t) => (setType(t), setDetails({}))}
          other={other}
          onOther={setOther}
          errors={errors}
        />
        {type && (
          <LeaveDetailsFields
            type={type}
            details={details}
            onDetails={setDetails}
            errors={errors}
            hoursHint={hoursHint}
          />
        )}
        <DatesSection
          dates={dates}
          onDates={setDates}
          holidays={holidays}
          today={boot.data.today}
          isWorkday={(d) => isWorkday(e.workSchedule, changes, d)}
          days={days}
          creditTaken={type === 'VL' || type === 'SL' || type === 'FL' ? days.creditDays : null}
          halfDays={halfDays}
          onHalfDays={(list) => setDetails({ ...details, halfDays: list })}
          errors={errors}
        />
        <div className="section-title mt-2">6.D Commutation</div>
        <div className="cols-2">
          {(['NOT_REQUESTED', 'REQUESTED'] as const).map((value) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name="comm"
                checked={commutation === value}
                onChange={() => setCommutation(value)}
              />
              <span>{value === 'REQUESTED' ? 'Requested' : 'Not requested'}</span>
            </label>
          ))}
        </div>
        <PrivacyAgree privacy={session.data?.privacy} agree={agree} onAgree={setAgree} error={errors.agree} />
        <p className="text-[0.8125rem] text-ink-2">
          After filing, print the form, sign it, and pass it to the {ROLE_LABELS[firstSigner]}. You can follow
          its status here.
        </p>
      </div>
      <div className="actions justify-end">
        <button type="button" className="btn" onClick={() => navigate('/mine')} disabled={submit.isPending}>
          Cancel
        </button>
        <button type="button" className="btn primary" onClick={send} disabled={submit.isPending}>
          {submit.isPending ? 'Filing…' : 'File and prepare the form'}
        </button>
      </div>
    </AppShell>
  );
}
