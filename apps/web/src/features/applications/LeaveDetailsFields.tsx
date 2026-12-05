/*
 * Section 6.B of the form in the GAS app's words: the details each leave type asks for (where it is
 * spent, in hospital or out patient, the illness, the study purpose, the CTO hours, the wellness
 * purpose). Only the fields for the chosen type show.
 */
import type { ReactNode } from 'react';
import {
  leaveType,
  LOCATION_CHOICES,
  OTHER_PURPOSE_CHOICES,
  SICK_CHOICES,
  STUDY_CHOICES,
  type LeaveDetails,
  type LeaveTypeCode,
} from '@leave/shared';

interface Props {
  type: LeaveTypeCode;
  details: LeaveDetails;
  onDetails: (details: LeaveDetails) => void;
  errors: Record<string, string>;
  /** The hint under "Hours of CTO to use", which depends on the dates picked. */
  hoursHint: string;
}

const ILLNESS_HINT = 'Visible only to you, your signatories and HR. Never included in emails.';

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="lbl">{label}</span>
      {children}
      {hint && <span className="hint block">{hint}</span>}
      {error && <span className="err block">{error}</span>}
    </label>
  );
}

function Choices<K extends string>(props: {
  name: string;
  record: Record<K, string>;
  value?: K;
  onPick: (k: K) => void;
  error?: string;
}) {
  return (
    <div className="choices">
      {(Object.keys(props.record) as K[]).map((k) => (
        <label key={k} className="choice">
          <input
            type="radio"
            name={props.name}
            checked={props.value === k}
            onChange={() => props.onPick(k)}
          />
          <span>{props.record[k]}</span>
        </label>
      ))}
      {props.error && <p className="text-xs text-danger">{props.error}</p>}
    </div>
  );
}

export function LeaveDetailsFields({ type, details, onDetails, errors, hoursHint }: Props) {
  const kind = leaveType(type).details;
  const set = (change: Partial<LeaveDetails>) => onDetails({ ...details, ...change });
  if (kind === 'NONE') {
    return null;
  }
  const illness = (
    <Field label="Illness (specify)" hint={ILLNESS_HINT}>
      <input
        className="input"
        value={details.illness ?? ''}
        maxLength={200}
        onChange={(e) => set({ illness: e.target.value })}
      />
    </Field>
  );

  return (
    <>
      <div className="section-title mt-2">6.B Details of leave</div>
      {kind === 'LOCATION' && (
        <>
          <Choices
            name="loc"
            record={LOCATION_CHOICES}
            value={details.location}
            onPick={(location) => set({ location })}
            error={errors['details.location']}
          />
          <Field
            label={details.location === 'ABROAD' ? 'Country (specify)' : 'Where (optional)'}
            error={errors['details.locationText']}
          >
            <input
              className="input"
              value={details.locationText ?? ''}
              maxLength={200}
              onChange={(e) => set({ locationText: e.target.value })}
            />
          </Field>
        </>
      )}
      {kind === 'SICK' && (
        <>
          <Choices
            name="sick"
            record={SICK_CHOICES}
            value={details.sick}
            onPick={(sick) => set({ sick })}
            error={errors['details.sick']}
          />
          {illness}
        </>
      )}
      {kind === 'ILLNESS' && illness}
      {kind === 'STUDY' && (
        <Choices
          name="study"
          record={STUDY_CHOICES}
          value={details.study}
          onPick={(study) => set({ study })}
          error={errors['details.study']}
        />
      )}
      {kind === 'HOURS' && (
        <Field label="Hours of CTO to use" hint={hoursHint} error={errors['details.hours']}>
          <input
            className="input"
            type="number"
            min="0.5"
            step="0.5"
            inputMode="decimal"
            value={details.hours ?? ''}
            onChange={(e) => set({ hours: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </Field>
      )}
      {kind === 'PURPOSE' && (
        <Field
          label="Purpose of leave"
          hint="Prints on the Wellness Leave form (FORM-ASHRDD-031)."
          error={errors['details.purpose']}
        >
          <textarea
            className="input"
            value={details.purpose ?? ''}
            maxLength={300}
            onChange={(e) => set({ purpose: e.target.value })}
          />
        </Field>
      )}
      {kind === 'OTHER' && (
        <div className="choices">
          <span className="text-[0.8125rem] text-ink-2">Other purpose (optional)</span>
          {(Object.keys(OTHER_PURPOSE_CHOICES) as (keyof typeof OTHER_PURPOSE_CHOICES)[]).map((k) => (
            <label key={k} className="choice">
              <input
                type="checkbox"
                checked={details.otherPurpose === k}
                onChange={(e) => set({ otherPurpose: e.target.checked ? k : undefined })}
              />
              <span>{OTHER_PURPOSE_CHOICES[k]}</span>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
