/*
 * A labelled text box with an optional hint below it and an error message in red, in the GAS app's
 * field style. Every form field in the app should be this one, so labels, hints and errors always
 * look the same and screen readers hear the hint and the error together with the label.
 */
import { useId, type InputHTMLAttributes } from 'react';

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function TextField({ label, hint, error, className = '', ...rest }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : '', error ? errorId : ''].filter((part) => part !== '').join(' ');
  return (
    <div className="field">
      <label htmlFor={id} className="lbl">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`input ${className}`.trim()}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="err">
          {error}
        </p>
      )}
    </div>
  );
}
