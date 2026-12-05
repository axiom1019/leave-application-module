/*
 * The sign-in page. govmail users click "Sign in with Google"; everyone else (staff without govmail,
 * COS staff) gets a 6-digit code at the email HR registered. On your own computer there is also a
 * "Sign in as (dev)" list. Once signed in, it goes back to the page the person wanted.
 */
import { APP_NAME, SYSTEM_ADMIN } from '@leave/shared';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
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
    <main className="flex min-h-screen items-start justify-center px-4 py-10 sm:items-center">
      <div className="w-full max-w-md rounded-lg border border-line bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-medium tracking-wide text-muted uppercase">DHSUD Region 10</p>
        <h1 className="mt-1 text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-muted">
          {APP_NAME}: file CSC Form No. 6 online, print it ready to sign, and follow its status.
        </p>

        {session.isError && (
          <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-danger">
            Cannot reach the server. Check your connection and try again.
          </p>
        )}
        {message && (
          <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
            {message}
          </p>
        )}

        {googleSignInEnabled && (
          <div className="mt-6 flex flex-col gap-2">
            <GoogleSignInButton onCredential={onGoogleCredential} />
            {googleSignIn.isPending && <p className="text-center text-sm text-muted">Signing you in…</p>}
            <div className="my-2 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" />
              or
              <span className="h-px flex-1 bg-line" />
            </div>
          </div>
        )}

        <section className="mt-6">
          <h2 className="mb-3 text-base font-semibold">Sign in with an emailed code</h2>
          <EmailCodeForm onVerify={(email, code) => codeSignIn.mutateAsync({ email, code })} />
        </section>

        {import.meta.env.DEV && (
          <div className="mt-6">
            <DevSignInPicker onPick={onDevPick} busy={devSignIn.isPending} />
          </div>
        )}

        <details className="mt-6 text-sm text-muted">
          <summary className="cursor-pointer py-2 font-medium text-ink">Can't sign in?</summary>
          <p className="mt-1">
            Only people registered by HR can sign in. Make sure you use the email address HR registered for
            you. If it still doesn't work, contact the system administrator, {SYSTEM_ADMIN}, or the
            Administrative Division.
          </p>
        </details>
      </div>
    </main>
  );
}
