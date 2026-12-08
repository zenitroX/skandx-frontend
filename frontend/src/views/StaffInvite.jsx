import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createStaffInviteClient } from '@/lib/supabaseClient';

const portal = '/?portal=admin';

export default function StaffInvite() {
  const [invite] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const usable =
    invite.get('type') === 'invite' &&
    invite.has('access_token') &&
    invite.has('refresh_token');

  useEffect(() => {
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search
    );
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
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <span className="font-serif text-xl font-semibold tracking-tight text-foreground">
              skandX
            </span>
            <span className="h-4 w-px bg-border" />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Staff Onboarding
            </span>
          </div>
          <Badge variant="verified" className="text-[11px]">
            <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
            Verified Invite
          </Badge>
        </div>

        <Card className="w-full rounded-xl py-0 gap-0 overflow-hidden">
          <CardHeader className="space-y-1.5 border-b border-border px-6 py-5">
            <CardTitle className="font-serif text-2xl font-medium text-foreground">
              Set your staff password
            </CardTitle>
            <CardDescription>
              Create a password (at least 8 characters) to activate your SKANDX operations desk
              access.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {usable ? (
              <form className="space-y-4" onSubmit={save}>
                <div className="space-y-1.5">
                  <Label htmlFor="staff-invite-password">New password</Label>
                  <Input
                    id="staff-invite-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="staff-invite-confirm">Confirm password</Label>
                  <Input
                    id="staff-invite-confirm"
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    placeholder="Re-enter your password"
                    required
                  />
                </div>
                {message && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive-soft-foreground"
                  >
                    {message}
                  </div>
                )}
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? 'Saving password...' : 'Save password'}
                </Button>
              </form>
            ) : (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="rounded-lg border border-pending-border bg-pending-soft px-3.5 py-3 text-xs font-medium text-pending-foreground"
                >
                  This staff invitation is missing or has expired.
                </div>
                <Button asChild variant="outline" className="w-full">
                  <a href={portal}>
                    <span className="material-icons-outlined size-3.5" aria-hidden="true">arrow_back</span>
                    Go to staff sign-in
                  </a>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
