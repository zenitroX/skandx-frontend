export async function signOutOfThisBrowser(auth) {
  try {
    const { error } = await auth.signOut();
    if (!error) return;
  } catch {
    // Server unreachable or refused: the local session is still removed below.
  }
  const { error } = await auth.signOut({ scope: 'local' });
  if (error) throw error;
}
