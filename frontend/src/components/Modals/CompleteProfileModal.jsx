import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function CompleteProfileModal({ isOpen, user, onSave, onClose }) {
  const [city, setCity] = useState(user?.city || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCity(user?.city || '');
      setPhone(user?.phone || '');
      setError('');
      setSaving(false);
    }
  }, [isOpen, user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmedCity = city.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedCity) {
      setError('Please enter your city or district.');
      return;
    }
    if (!trimmedPhone || trimmedPhone.replace(/\D/g, '').length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }
    setSaving(true);
    try {
      await onSave?.({ city: trimmedCity, phone: trimmedPhone });
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Complete your buyer profile</DialogTitle>
          <DialogDescription>
            Add your preferred location and phone number so our auction advisors can share matching verified listings.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="rounded-md border border-destructive-border bg-destructive-soft px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="complete-city" className="flex items-center gap-1.5">
              <span className="material-icons-outlined size-3.5 text-muted-foreground" aria-hidden="true">room</span>
              Location (City / District)
            </Label>
            <Input
              id="complete-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Chennai, Bengaluru, Mumbai"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="complete-phone" className="flex items-center gap-1.5">
              <span className="material-icons-outlined size-3.5 text-muted-foreground" aria-hidden="true">phone</span>
              Phone Number
            </Label>
            <Input
              id="complete-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98400 00000"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
              Skip for now
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save & Continue'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
