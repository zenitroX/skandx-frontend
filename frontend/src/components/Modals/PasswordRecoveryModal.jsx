import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { supabase } from '../../lib/supabaseClient';

const MIN_LENGTH = 6;

/**
 * Opened when a password-reset link signs the buyer in. Saving the new password here is what retires the
 * old one; without this step the link only signed the buyer in.
 */
export default function PasswordRecoveryModal({ onClose }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    if (!supabase) {
      setError('Customer authentication is not configured.');
      return;
    }
    setSaving(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Set a new password</DialogTitle>
          <DialogDescription>
            {done
              ? 'Your password is updated. You are signed in.'
              : 'Choose the password you will use from now on. Your old password stops working once you save.'}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="rounded-md border border-destructive-border bg-destructive-soft px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}

        {done ? (
          <Button type="button" onClick={onClose} className="w-full">Continue</Button>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="recovery-password">New password</Label>
              <PasswordInput
                id="recovery-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`Minimum ${MIN_LENGTH} characters`}
                minLength={MIN_LENGTH}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recovery-confirm">Confirm new password</Label>
              <PasswordInput
                id="recovery-confirm"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Type it again"
                minLength={MIN_LENGTH}
                required
              />
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? 'Please wait...' : 'Save new password'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
