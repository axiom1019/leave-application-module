/*
 * The signed-in person for the whole app. useAuth() loads /api/auth/me once and keeps it in TanStack
 * Query's cache under ['session']. Every sign-in puts its answer in that same cache, and keeps the CSRF
 * token in lib/api.ts so later writes carry it. Sign-out empties it.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { roleSet, type RoleSet, type SessionDto } from '@leave/shared';
import { setCsrfToken } from '../../lib/api';
import { devSignInAs, getSession, signInWithGoogle, signOut, verifyCode } from './auth.api';

const SESSION_KEY = ['session'];

async function loadSession(): Promise<SessionDto> {
  const session = await getSession();
  setCsrfToken(session.csrfToken);
  return session;
}

export function useAuth() {
  const queryClient = useQueryClient();
  const session = useQuery({ queryKey: SESSION_KEY, queryFn: loadSession, staleTime: Infinity });

  function remember(next: SessionDto): void {
    setCsrfToken(next.csrfToken);
    queryClient.setQueryData(SESSION_KEY, next);
  }

  const googleSignIn = useMutation({ mutationFn: signInWithGoogle, onSuccess: remember });
  const codeSignIn = useMutation({
    mutationFn: (input: { email: string; code: string }) => verifyCode(input.email, input.code),
    onSuccess: remember,
  });
  const devSignIn = useMutation({ mutationFn: devSignInAs, onSuccess: remember });

  const signOutMutation = useMutation({
    mutationFn: signOut,
    // Forget the person on this page even if the server already ended the session.
    onSettled: async () => {
      setCsrfToken(null);
      // Drop everything loaded for this person, then ask the server again who is signed in (nobody).
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
      await queryClient.invalidateQueries({ queryKey: SESSION_KEY });
    },
  });

  return {
    session,
    me: session.data?.me ?? null,
    googleSignIn,
    codeSignIn,
    devSignIn,
    signOut: signOutMutation,
  };
}

/** The signed-in person's roles, for the checks in @leave/shared (seesLeave, isDtrOfficer, …). */
export function useRoles(): RoleSet {
  const { me } = useAuth();
  return roleSet(me?.employee.roles ?? []);
}
