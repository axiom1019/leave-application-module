/*
 * "File leave": CSC Form No. 6, items 6.A to 6.D, on one phone-friendly page. Items 1–5 (name, office,
 * position, salary) come from your record. The working days are counted as you pick dates, skipping
 * weekends, holidays and your days off; the server counts again when you file.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  dateRange,
  formatLongDate,
  leaveDays,
  leaveTypesFor,
  type LeaveDetails,
  type LeaveForm,
  type LeaveTypeCode,
} from '@leave/shared';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { ErrorNote } from '../../components/ui/ErrorNote';
import { RadioGroup } from '../../components/ui/RadioGroup';
import { SelectField } from '../../components/ui/SelectField';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api';
import { adminKeys, getBootstrap } from '../admin/admin.api';
import { useAuth } from '../auth/useAuth';
import { applicationKeys, fileLeave } from './applications.api';
import { LeaveDetailsFields } from './LeaveDetailsFields';

export function FileLeavePage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bootstrap = useQuery({ queryKey: adminKeys.bootstrap, queryFn: getBootstrap });
  // One key per form: if "File leave" is pressed twice, the server files it only once.
  const idempotencyKey = useRef(crypto.randomUUID());

  const [type, setType] = useState<LeaveTypeCode | ''>('');
  const [details, setDetails] = useState<LeaveDetails>({});
  const [leaveTypeOther, setLeaveTypeOther] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [halfDays, setHalfDays] = useState<string[]>([]);
  const [commutation, setCommutation] = useState<'REQUESTED' | 'NOT_REQUESTED'>('NOT_REQUESTED');

  const dates = useMemo(() => {
    if (start === '' || (end !== '' && end < start)) {
      return [];
    }
    return dateRange(start, end === '' ? start : end).slice(0, 366);
  }, [start, end]);

  const days = useMemo(() => {
    if (me === null || bootstrap.data === undefined) {
      return null;
    }
    const holidays = new Set(bootstrap.data.holidays.map((holiday) => holiday.date));
    const halves = halfDays.filter((date) => dates.includes(date));
    return leaveDays(dates, holidays, me.employee.workSchedule, me.scheduleChanges, halves);
  }, [dates, halfDays, me, bootstrap.data]);

  const submit = useMutation({
    mutationFn: (form: LeaveForm) => fileLeave({ idempotencyKey: idempotencyKey.current, form }),
    onSuccess: async (app) => {
      await queryClient.invalidateQueries({ queryKey: applicationKeys.all });
      await queryClient.invalidateQueries({ queryKey: ['session'] });
      navigate(`/applications/${app.applicationId}`);
    },
  });

  if (me === null) {
    return null;
  }
  if (!me.canFile) {
    return (
      <AppShell title="File leave">
        <p className="rounded-md border border-line bg-white p-4">{me.cannotFileReason}</p>
      </AppShell>
    );
  }

  const errors: Record<string, string> = {};
  if (submit.error instanceof ApiError) {
    for (const field of submit.error.fields) {
      errors[field.path] = field.message;
    }
  }
  const types = leaveTypesFor(me.employee).map((t) => ({ value: t.code, label: t.label }));

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (type === '') {
      return;
    }
    const halves = halfDays.filter((date) => days?.workDates.includes(date));
    submit.mutate({
      leaveType: type,
      leaveTypeOther: type === 'OTHERS' ? leaveTypeOther : undefined,
      details: { ...details, halfDays: halves.length > 0 ? halves : undefined },
      dates,
      commutation,
    });
  }

  function toggleHalf(date: string) {
    setHalfDays((list) => (list.includes(date) ? list.filter((d) => d !== date) : [...list, date]));
  }

  const employee = me.employee;
  return (
    <AppShell title="File leave">
      <section className="rounded-lg border border-line bg-white p-4 text-sm" aria-label="Your details">
        <p className="font-medium">{employee.fullName}</p>
        <p className="text-muted">
          {employee.position}, {employee.divisionName}
          {employee.salary ? ` · Salary ${employee.salary}` : ''}
        </p>
        <p className="mt-1 text-xs text-muted">
          Items 1 to 5 come from your record. To correct them, use My profile.
        </p>
      </section>

      <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-white p-4">
        <SelectField
          label="6.A Type of leave"
          placeholder="Choose the type of leave"
          options={types}
          value={type}
          required
          onChange={(event) => {
            setType(event.target.value as LeaveTypeCode);
            setDetails({});
          }}
          error={errors.leaveType}
        />
        {type !== '' && (
          <LeaveDetailsFields
            type={type}
            details={details}
            leaveTypeOther={leaveTypeOther}
            onDetails={setDetails}
            onLeaveTypeOther={setLeaveTypeOther}
            errors={errors}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="6.C First day"
            type="date"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
            error={errors.dates}
          />
          <TextField
            label="Last day"
            type="date"
            min={start}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            hint="Leave empty for one day."
          />
        </div>

        {days !== null && dates.length > 0 && (
          <div className="rounded-md bg-slate-50 p-3 text-sm" aria-live="polite">
            <p>
              <strong>{days.workingDays}</strong> working day{days.workingDays === 1 ? '' : 's'} (weekends,
              holidays and days off are not counted)
            </p>
            {days.workDates.length > 0 && days.workDates.length <= 31 && (
              <fieldset className="mt-2">
                <legend className="text-xs text-muted">Tick any half days:</legend>
                <div className="mt-1 flex flex-wrap gap-2">
                  {days.workDates.map((date) => (
                    <label
                      key={date}
                      className="flex items-center gap-1 rounded border border-line bg-white px-2 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={halfDays.includes(date)}
                        onChange={() => toggleHalf(date)}
                      />
                      {formatLongDate(date)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        )}

        <RadioGroup
          label="6.D Commutation"
          value={commutation}
          options={[
            { value: 'NOT_REQUESTED', label: 'Not requested' },
            { value: 'REQUESTED', label: 'Requested' },
          ]}
          onChange={(value) => setCommutation(value as 'REQUESTED' | 'NOT_REQUESTED')}
        />

        <ErrorNote error={submit.error} />
        <div>
          <Button type="submit" disabled={submit.isPending || type === '' || dates.length === 0}>
            {submit.isPending ? 'Filing…' : 'File leave'}
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
