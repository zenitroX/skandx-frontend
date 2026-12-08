import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getStaffGeminiKeyApi, updateStaffGeminiKeyApi } from '@/data/api';

export default function StaffGeminiSettings() {
  const [configured, setConfigured] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getStaffGeminiKeyApi(controller.signal)
      .then((result) => { if (!controller.signal.aborted) setConfigured(result.configured); })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, []);

  async function update(action) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await updateStaffGeminiKeyApi(action, action === 'save' ? key.trim() : undefined);
      setConfigured(result.configured);
      setKey('');
      setMessage(result.configured ? 'Gemini key saved.' : 'Gemini key removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <h2 className="font-serif text-lg font-medium">Gemini API key</h2>
        <p className="text-sm text-muted-foreground">
          Optional. Gemini suggestions use the quota and billing of your Google project.
        </p>
        <p role="status" className="text-sm">{message || (configured === true ? 'Key configured' : configured === false ? 'No key saved' : '')}</p>
        {error && <p role="alert" className="text-sm">{error}</p>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          update('save');
        }}>
          <label className="min-w-56 space-y-1">
            <span className="text-sm font-medium">{configured ? 'Replacement API key' : 'API key'}</span>
            <Input type="password" autoComplete="off" spellCheck={false} value={key} maxLength={200}
              onChange={(event) => setKey(event.target.value)} required />
          </label>
          <Button type="submit" disabled={busy || !key.trim()}>{configured ? 'Replace key' : 'Save key'}</Button>
          {configured && <Button type="button" variant="outline" disabled={busy} onClick={() => update('remove')}>Remove key</Button>}
        </form>
      </CardContent>
    </Card>
  );
}
