/*
 * The sign-in page. govmail users click "Sign in with Google"; everyone else (staff without govmail,
 * COS staff) gets a 6-digit code at the email HR registered. On your own computer there is also a
 * "Sign in as (dev)" list. Once signed in, it goes back to the page the person wanted.
 */
import { APP_FULL_NAME, APP_NAME, SYSTEM_ADMIN } from '@leave/shared';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import seal from '../../assets/seal.png';
import { ApiError } from '../../lib/api';
import { DevSignInPicker } from './DevSignInPicker';
import { EmailCodeForm } from './EmailCodeForm';
import { GoogleSignInButton, googleSignInEnabled } from './GoogleSignInButton';
import { useAuth } from './useAuth';

function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return 'Sign-in failed. Please try again.';
}

export function LoginPage() {
  const { me, session, googleSignIn, codeSignIn, devSignIn } = useAuth();
  const location = useLocation();
  const [message, setMessage] = useState('');
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (me !== null) {
    return <Navigate to={from} replace />;
  }

  function onGoogleCredential(credential: string) {
    setMessage('');
    googleSignIn.mutate(credential, { onError: (error) => setMessage(messageOf(error)) });
  }

  function onDevPick(key: string) {
    setMessage('');
    devSignIn.mutate(key, { onError: (error) => setMessage(messageOf(error)) });
  }

  return (
    <main className="centered">
      <div className="centered-brand">
        <img src={seal} alt="" />
        <span>
          {APP_NAME}
          <small>{APP_FULL_NAME}</small>
        </span>
      </div>
      <div className="card centered-card">
        <div className="kicker">DHSUD Region 10</div>
        <h1>Sign in</h1>
        <p className="lead">
          DHSUD Region 10 staff records in one place: file and follow your leave (CSC Form No. 6), see your
          leave credits, and print your DTR (CS Form 48).
        </p>

        {session.isError && (
          <p role="alert" className="form-err mb-3">
            Cannot reach the server. Check your connection and try again.
          </p>
        )}
        {message && (
          <p role="alert" className="form-err mb-3">
            {message}
          </p>
        )}

        {googleSignInEnabled && (
          <div className="flex flex-col gap-2">
            <GoogleSignInButton onCredential={onGoogleCredential} />
            {googleSignIn.isPending && <p className="text-center text-sm text-muted">Signing you in…</p>}
            <div className="my-2 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>
          </div>
        )}

        <section>
          <h2 className="mb-3 text-sm font-semibold">Sign in with an emailed code</h2>
          <EmailCodeForm onVerify={(email, code) => codeSignIn.mutateAsync({ email, code })} />
        </section>

        {import.meta.env.DEV && (
          <div className="mt-6">
            <DevSignInPicker onPick={onDevPick} busy={devSignIn.isPending} />
          </div>
        )}

        <details className="login-foot">
          <summary className="cursor-pointer font-medium text-ink-2">Can't sign in?</summary>
          <p className="mt-1">
            Only registered people can sign in. Make sure you use the email address that was registered for
            you. If your email is not registered, or it still doesn't work, contact the system administrator,{' '}
            <b>{SYSTEM_ADMIN}</b>.
          </p>
        </details>
      </div>
    </main>
  );
}
