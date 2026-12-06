import React, { useEffect, useState } from 'react';
import { createStaffInviteClient } from '../lib/supabaseClient';
import './StaffDesk.css';

export default function StaffInvite() {
  const [invite] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const usable = invite.get('type') === 'invite' && invite.has('access_token') && invite.has('refresh_token');
  const adminUrl = '/admin';

  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get('password');
    if (password !== form.get('confirm')) {
      setMessage('The passwords do not match.');
      return;
    }
    const client = createStaffInviteClient();
    if (!client) {
      setMessage('This site is missing its Supabase configuration.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const login = await client.auth.setSession({
        access_token: invite.get('access_token'),
        refresh_token: invite.get('refresh_token'),
      });
      if (login.error) throw new Error('This staff invitation has expired or is invalid.');
      const updated = await client.auth.updateUser({ password });
      if (updated.error) throw updated.error;
      window.location.replace(adminUrl);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="container staff-account-settings" style={{ maxWidth: 520, paddingBlock: 48 }}>
    <h1>Set your staff password</h1>
    {usable ? (
      <form onSubmit={submit}>
        <label className="form-field">New password
          <input name="password" type="password" minLength={8} autoComplete="new-password" required />
        </label>
        <label className="form-field">Confirm password
          <input name="confirm" type="password" minLength={8} autoComplete="new-password" required />
        </label>
        {message && <p role="alert">{message}</p>}
        <button className="btn btn-gold" disabled={busy}>Save password and sign in</button>
      </form>
    ) : <>
      <p role="alert">This staff invitation is missing or has expired.</p>
      <a href={adminUrl}>Go to staff sign-in</a>
    </>}
  </main>;
}
