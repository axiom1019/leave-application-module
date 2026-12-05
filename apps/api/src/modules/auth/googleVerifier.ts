/*
 * Checks the ID token Google's sign-in button gave the browser: Google's signature, that it hasn't
 * expired, and that it was made for OUR client id (GOOGLE_CLIENT_ID). Only then is the email trusted.
 * Tests pass their own fake verifier instead of calling Google.
 */
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';

export interface GoogleIdentity {
  /** Google's permanent id for the account. */
  subject: string;
  email: string;
  emailVerified: boolean;
}

export type GoogleVerifier = (credential: string) => Promise<GoogleIdentity>;

const client = new OAuth2Client();

export const verifyGoogleCredential: GoogleVerifier = async (credential) => {
  if (env.GOOGLE_CLIENT_ID === '') {
    throw new AppError('BUSY', 'Google sign-in is not set up on the server. Use an emailed code instead.');
  }
  const ticket = await client.verifyIdToken({ idToken: credential, audience: env.GOOGLE_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email) {
    throw new Error('The Google token has no account id or email');
  }
  return {
    subject: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: payload.email_verified === true,
  };
};
