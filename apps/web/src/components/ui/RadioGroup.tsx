/*
 * A labelled group of choice cards (one may be picked), e.g. "Within the Philippines / Abroad", in
 * the GAS app's style: the picked card turns light blue. Big tap targets help on phones.
 */
import { useId } from 'react';

interface RadioGroupProps {
  label: string;
  value: string;
  options: { value: string; label: string; hint?: string }[];
  onChange: (value: string) => void;
  error?: string;
}

export function RadioGroup({ label, value, options, onChange, error }: RadioGroupProps) {
  const name = useId();
  return (
    <fieldset className="field">
      <legend className="lbl">{label}</legend>
      <div className="choices row">
        {options.map((option) => (
          <label key={option.value} className="choice">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>
              {option.label}
              {option.hint && <small>{option.hint}</small>}
            </span>
          </label>
        ))}
      </div>
      {error && <p className="err">{error}</p>}
    </fieldset>
  );
}
