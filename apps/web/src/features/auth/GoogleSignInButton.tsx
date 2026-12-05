/*
 * Google's own "Sign in with Google" button. It shows only when VITE_GOOGLE_CLIENT_ID is set in .env
 * (see docs/google-setup.md). When the person picks their account, Google gives us a credential, which
 * we pass to onCredential; the API checks it.
 */
import { useEffect, useRef, useState } from 'react';
import { loadGoogleScript } from '../../lib/googleIdentity';

const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';

export const googleSignInEnabled = CLIENT_ID !== '';

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
}

export function GoogleSignInButton({ onCredential }: GoogleSignInButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const [loadError, setLoadError] = useState('');

  // Google calls back later, so keep a ref to the newest onCredential.
  const onCredentialRef = useRef(onCredential);
  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!googleSignInEnabled) {
      return;
    }
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        const google = window.google;
        if (cancelled || buttonRef.current === null || google === undefined) {
          return;
        }
        google.accounts.id.initialize({
          client_id: CLIENT_ID,
          auto_select: false,
          callback: (response) => {
            if (response.credential) {
              onCredentialRef.current(response.credential);
            }
          },
        });
        google.accounts.id.renderButton(buttonRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          width: 280,
        });
      })
      .catch(() => setLoadError('Could not load Google sign-in. Check your internet connection.'));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!googleSignInEnabled) {
    return null;
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={buttonRef} className="flex min-h-11 justify-center" />
      {loadError && <p className="text-sm text-danger">{loadError}</p>}
    </div>
  );
}
