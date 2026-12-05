/*
 * Tells TypeScript which VITE_ settings from .env the web app reads. Only VITE_ settings reach the
 * browser, so never put a secret in one.
 */
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Google OAuth client id for the "Sign in with Google" button. Empty hides the button. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}
