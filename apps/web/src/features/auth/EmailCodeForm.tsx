/*
 * "Sign in with an emailed code", in two steps (wording from the GAS app's login page):
 * 1. the person types their registered email and we email them a 6-digit code;
 * 2. they type the code. "Use another email" and "Send a new code" are there if it doesn't arrive.
 */
import { useState, type FormEvent } from 'react';
import { SYSTEM_ADMIN } from '@leave/shared';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { ApiError } from '../../lib/api';
import { requestCode } from './auth.api';

interface EmailCodeFormProps {
  /** Checks the code and signs in. Throws an ApiError when the code is wrong. */
  onVerify: (email: string, code: string) => Promise<unknown>;
}

function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

export function EmailCodeForm({ onVerify }: EmailCodeFormProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    setBusy(true);
    setError('');
    try {
      await requestCode(email);
      setStep('code');
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setBusy(false);
    }
  }

  async function checkCode() {
    setBusy(true);
    setError('');
    try {
      await onVerify(email, code);
    } catch (caught) {
      setError(messageOf(caught));
      setBusy(false);
    }
  }

  function onSubmitEmail(event: FormEvent) {
    event.preventDefault();
    void sendCode();
  }

  function onSubmitCode(event: FormEvent) {
    event.preventDefault();
    void checkCode();
  }

  if (step === 'email') {
    return (
      <form onSubmit={onSubmitEmail} className="flex flex-col gap-4">
        <TextField
          label="Your registered email"
          hint="Use your dhsud.gov.ph address or the personal email HR registered. We email you a 6-digit code."
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={error || undefined}
          required
        />
        <Button type="submit" disabled={busy || email === ''} className="big w-full">
          {busy ? 'Sending…' : 'Email me a sign-in code'}
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmitCode} className="flex flex-col gap-4">
      <p className="notice info" role="status">
        If {email} is registered, a 6-digit code is on its way. It works for 10 minutes. No code? Your email
        may not be registered: contact the system administrator, <b>{SYSTEM_ADMIN}</b>.
      </p>
      <TextField
        label="Sign-in code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        error={error || undefined}
        className="text-center font-mono text-2xl tracking-[0.5em]"
        required
        autoFocus
      />
      <Button type="submit" disabled={busy || code.length !== 6} className="big w-full">
        {busy ? 'Checking…' : 'Sign in'}
      </Button>
      <div className="flex flex-wrap justify-between gap-2">
        <Button
          variant="secondary"
          onClick={() => {
            setStep('email');
            setCode('');
            setError('');
          }}
        >
          Use another email
        </Button>
        <Button variant="secondary" onClick={() => void sendCode()} disabled={busy}>
          Send a new code
        </Button>
      </div>
    </form>
  );
}
