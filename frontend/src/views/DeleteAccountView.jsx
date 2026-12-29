import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { deleteMyAccountApi } from '../data/api';

// Google Play links to this page, so it must work without the app installed.
export default function DeleteAccountView({ user, onSignIn, onDeleted }) {
  const { contact } = useSiteSettings();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const handleDelete = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await deleteMyAccountApi();
      setDone(result);
      onDeleted();
    } catch (err) {
      setError(err.message || 'Your account could not be deleted. Please try again.');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 text-sm leading-relaxed text-foreground/80 sm:px-6">
      <header className="space-y-2">
        <h1 className="font-serif text-3xl font-medium text-foreground">Delete your Skandaxis account</h1>
        <p>This works for accounts made in the Skandaxis app or on this website. You do not need the app installed.</p>
      </header>

      {done ? (
        <p role="status" className="rounded-md bg-verified-soft px-4 py-3 text-verified-foreground">
          Your account has been deleted.
          {done.agreementsKept > 0 && ' Your signed service agreement is kept as the contract record.'}
        </p>
      ) : (
        <section className="space-y-3 rounded-xl bg-card p-5 shadow-sm">
          {!user?.isLoggedIn ? (
            <>
              <p>Sign in first, so we know the account is yours.</p>
              <Button onClick={onSignIn}>Sign in</Button>
            </>
          ) : (
            <>
              <p>
                Signed in as <strong className="text-foreground">{user.email}</strong>.
              </p>
              {confirming ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-foreground">Delete this account for good? This cannot be undone.</span>
                  <Button variant="destructive" disabled={busy} onClick={handleDelete}>
                    {busy ? 'Deleting…' : 'Yes, delete it'}
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
                    Keep my account
                  </Button>
                </div>
              ) : (
                <Button variant="destructive" onClick={() => setConfirming(true)}>
                  Delete my account
                </Button>
              )}
            </>
          )}
          {error && <p role="alert" className="text-destructive">{error}</p>}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-serif text-xl font-medium text-foreground">What is deleted</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Your sign-in, profile, saved properties and viewed properties.</li>
          <li>Your name, phone, email and message on advisor requests.</li>
        </ul>
        <h2 className="pt-2 font-serif text-xl font-medium text-foreground">What is kept</h2>
        <p>
          If you accepted a paid-assistance service agreement, that agreement and its request are kept as the contract
          record.
        </p>
      </section>

      <p>
        Can&apos;t sign in? Email{' '}
        <a className="underline hover:text-foreground" href={`mailto:${contact.support_email}?subject=Delete%20my%20account`}>
          {contact.support_email}
        </a>{' '}
        from the address on your account.
      </p>
    </div>
  );
}
