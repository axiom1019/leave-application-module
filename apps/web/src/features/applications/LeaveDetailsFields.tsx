/*
 * Section 6.B of the form: the details each leave type asks for (where it is spent, in hospital or out
 * patient, the illness, the study purpose, the CTO hours…). Only the fields for the chosen type show.
 */
import {
  leaveType,
  LOCATION_CHOICES,
  OTHER_PURPOSE_CHOICES,
  SICK_CHOICES,
  STUDY_CHOICES,
  type LeaveDetails,
  type LeaveTypeCode,
} from '@leave/shared';
import { RadioGroup } from '../../components/ui/RadioGroup';
import { TextField } from '../../components/ui/TextField';

const choices = (record: Record<string, string>) =>
  Object.entries(record).map(([value, label]) => ({ value, label }));

interface Props {
  type: LeaveTypeCode;
  details: LeaveDetails;
  leaveTypeOther: string;
  onDetails: (details: LeaveDetails) => void;
  onLeaveTypeOther: (value: string) => void;
  errors: Record<string, string>;
}

export function LeaveDetailsFields({
  type,
  details,
  leaveTypeOther,
  onDetails,
  onLeaveTypeOther,
  errors,
}: Props) {
  const kind = leaveType(type).details;
  const set = (change: Partial<LeaveDetails>) => onDetails({ ...details, ...change });

  if (kind === 'LOCATION') {
    return (
      <>
        <RadioGroup
          label="Where will the leave be spent?"
          value={details.location ?? ''}
          options={choices(LOCATION_CHOICES)}
          onChange={(value) => set({ location: value as 'PH' | 'ABROAD' })}
          error={errors['details.location']}
        />
        <TextField
          label={details.location === 'ABROAD' ? 'Country' : 'Place (optional)'}
          value={details.locationText ?? ''}
          onChange={(event) => set({ locationText: event.target.value })}
          error={errors['details.locationText']}
        />
      </>
    );
  }
  if (kind === 'SICK') {
    return (
      <>
        <RadioGroup
          label="Sick leave"
          value={details.sick ?? ''}
          options={choices(SICK_CHOICES)}
          onChange={(value) => set({ sick: value as 'HOSPITAL' | 'OUTPATIENT' })}
          error={errors['details.sick']}
        />
        <TextField
          label="Illness (optional)"
          hint="Only you, your signatories and HR can see this. Emails never include it."
          value={details.illness ?? ''}
          onChange={(event) => set({ illness: event.target.value })}
        />
      </>
    );
  }
  if (kind === 'ILLNESS') {
    return (
      <TextField
        label="Illness (optional)"
        hint="Only you, your signatories and HR can see this. Emails never include it."
        value={details.illness ?? ''}
        onChange={(event) => set({ illness: event.target.value })}
      />
    );
  }
  if (kind === 'STUDY') {
    return (
      <RadioGroup
        label="Purpose of the study leave"
        value={details.study ?? ''}
        options={choices(STUDY_CHOICES)}
        onChange={(value) => set({ study: value as 'MASTERS' | 'BAR' })}
        error={errors['details.study']}
      />
    );
  }
  if (kind === 'OTHER') {
    return (
      <>
        <RadioGroup
          label="Other purpose (optional)"
          value={details.otherPurpose ?? ''}
          options={choices(OTHER_PURPOSE_CHOICES)}
          onChange={(value) => set({ otherPurpose: value as 'MONETIZATION' | 'TERMINAL' })}
        />
        <TextField
          label="Specify the leave"
          value={leaveTypeOther}
          onChange={(event) => onLeaveTypeOther(event.target.value)}
          error={errors.leaveTypeOther}
        />
      </>
    );
  }
  if (kind === 'PURPOSE') {
    return (
      <TextField
        label="Purpose of leave"
        value={details.purpose ?? ''}
        onChange={(event) => set({ purpose: event.target.value })}
        error={errors['details.purpose']}
      />
    );
  }
  if (kind === 'HOURS') {
    return (
      <TextField
        label="Hours of CTO to use"
        hint="8 hours make a day. Half hours are allowed."
        type="number"
        inputMode="decimal"
        min={0.5}
        step={0.5}
        value={details.hours ?? ''}
        onChange={(event) =>
          set({ hours: event.target.value === '' ? undefined : Number(event.target.value) })
        }
        error={errors['details.hours']}
      />
    );
  }
  return null;
}
