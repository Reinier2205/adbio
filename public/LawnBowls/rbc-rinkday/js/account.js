import { AppError, connect, explain, request } from './backend.js';

const appAddress = () => location.origin + location.pathname;

export async function signInWithGoogle() {
  const db = await connect();
  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: appAddress(), queryParams: { prompt: 'select_account' } },
  });
  if (error) throw explain(error);
}

export async function signOut() {
  const db = await connect();
  await db.auth.signOut({ scope: 'local' });
}

// Returns the signed-in person, or null when nobody is signed in.
export async function loadPerson() {
  const cameFromGoogle = takeSignInReply();
  const db = await connect();
  const { data: { session }, error } = await db.auth.getSession();
  if (error && !error.status) throw explain(error);
  if (!session) {
    if (cameFromGoogle) throw new AppError('Google sign-in was not completed. Please try again.', { signedOut: true });
    return null;
  }

  const [person, testPlayer] = await Promise.all([
    request((client) => client
      .from('rbc_profiles')
      .select('email, display_name, role, approved, player_id, claimed_name, claims_player')
      .eq('user_id', session.user.id)
      .maybeSingle()),
    request((client) => client.rpc('rbc_test_player')).catch(() => null), // Only for testing, so it never stops anyone.
  ]);
  if (!person) {
    await signOut();
    throw new AppError('That sign-in no longer exists. Please sign in again.', { signedOut: true });
  }
  return { ...person, test_player: testPlayer, just_signed_in: cameFromGoogle };
}

// A test account becomes admin, member or new.
export const testAs = (role) => request((db) => db.rpc('rbc_test_as', { new_role: role }));

export function claimName(name, isPlayer) {
  return request((db) => db.rpc('rbc_claim_name', { claimed_name: name, is_player: isPlayer }));
}

// Google sends people back with ?code= or ?error=. Supabase uses the code; an error is cleared here.
function takeSignInReply() {
  const reply = new URLSearchParams(location.search);
  const failed = reply.has('error') || location.hash.startsWith('#error=');
  if (failed) history.replaceState(null, '', appAddress());
  return failed || reply.has('code');
}
