import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/lib/supabaseClient';
import { updateContactSettingsApi } from '../../data/api';

const FIELDS = [
  { key: 'hotline_tel', label: 'Call number', type: 'tel', placeholder: '+91XXXXXXXXXX', help: 'What the Call buttons dial.' },
  { key: 'hotline_display', label: 'Call number as shown', placeholder: '+91 XXXXX XXXXX', help: 'How the number is written on the website.' },
  { key: 'whatsapp_number', label: 'WhatsApp number', type: 'tel', placeholder: '91XXXXXXXXXX', help: 'Include the country code.' },
  { key: 'whatsapp_message', label: 'WhatsApp greeting', help: 'Already typed in the chat when someone taps WhatsApp.' },
  { key: 'support_email', label: 'Support email', type: 'email' },
  { key: 'office_address', label: 'Office address' },
];

/** The advisory desk's contact details (Supabase site_settings, row "contact"), read by this website and the app. */
export default function ContactTab() {
  const [values, setValues] = useState(null); // null while loading
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null); // { text, failed }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      // The stored row itself: the site's merged copy fills blanks with built-in numbers.
      const { data, error } = supabase
        ? await supabase.from('site_settings').select('value').eq('key', 'contact').maybeSingle()
        : { data: null, error: new Error('Supabase is not configured.') };
      if (cancelled) return;
      if (error) setStatus({ text: `Could not load the current details: ${error.message}`, failed: true });
      setValues(data?.value || {});
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const changes = Object.fromEntries(FIELDS.map(({ key }) => [key, (values[key] || '').trim()]));
      const { contact } = await updateContactSettingsApi(changes);
      setValues(contact);
      setStatus({ text: 'Saved. The website and app show the new details the next time they are opened.' });
    } catch (error) {
      setStatus({ text: error.message, failed: true });
    }
    setSaving(false);
  }

  return (
    <Card className="rounded-xl py-0 gap-0 overflow-hidden">
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-serif text-xl font-medium text-foreground">Contact details</h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          The advisory desk numbers, email and address shown on the website and in the app.
        </p>
      </div>

      {values === null ? (
        <p className="p-5 text-sm text-muted-foreground" role="status">Loading…</p>
      ) : (
        <form onSubmit={save} className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(({ key, label, help, ...input }) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`contact-${key}`}>{label}</Label>
                <Input
                  {...input}
                  id={`contact-${key}`}
                  required
                  value={values[key] || ''}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                />
                {help && <p className="text-xs text-muted-foreground">{help}</p>}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            {status && (
              <p
                className={`text-xs font-medium ${status.failed ? 'text-destructive-soft-foreground' : 'text-verified-foreground'}`}
                role={status.failed ? 'alert' : 'status'}
              >
                {status.text}
              </p>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
