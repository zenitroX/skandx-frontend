import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { createStaffInviteClient } from '@/lib/supabaseClient';

const portal = '/?portal=admin';

export default function StaffInvite() {
  const [invite] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const usable = invite.get('type') === 'invite' && invite.has('access_token') && invite.has('refresh_token');

  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, []);

  async function save(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = data.get('password');
    if (password !== data.get('confirm')) {
      setMessage('The passwords do not match.');
      return;
    }
    const client = createStaffInviteClient();
    if (!client) {
      setMessage('Staff password setup is unavailable.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const session = await client.auth.setSession({
        access_token: invite.get('access_token'),
        refresh_token: invite.get('refresh_token'),
      });
      if (session.error) throw new Error('This invitation is invalid or has expired.');
      const result = await client.auth.updateUser({ password });
      if (result.error) throw result.error;
      window.location.replace(portal);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardContent className="space-y-4 p-6">
          <h1 className="font-serif text-2xl">Set your staff password</h1>
          {usable ? (
            <form className="space-y-4" onSubmit={save}>
              <label className="block space-y-1">New password
                <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
              </label>
              <label className="block space-y-1">Confirm password
                <Input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
              </label>
              {message && <p role="alert">{message}</p>}
              <Button type="submit" disabled={busy}>Save password</Button>
            </form>
          ) : (
            <>
              <p role="alert">This staff invitation is missing or has expired.</p>
              <a className="underline" href={portal}>Go to staff sign-in</a>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
