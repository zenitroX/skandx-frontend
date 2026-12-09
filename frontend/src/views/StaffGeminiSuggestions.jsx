import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { suggestStaffCandidateFieldsApi } from '@/data/api';

export default function StaffGeminiSuggestions({ candidateId, fields, draft, setDraft, disabled }) {
  const [suggestions, setSuggestions] = useState(null);
  const [selected, setSelected] = useState([]);
  const [undo, setUndo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  async function analyze() {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setConfirm(false);
    setError('');
    try {
      const result = await suggestStaffCandidateFieldsApi(candidateId, controller.signal);
      if (!controller.signal.aborted) {
        setSuggestions(result.suggestions);
        setSelected([]);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function apply(names) {
    const changes = names.filter((name) => suggestions[name]?.value && suggestions[name].value !== draft[name]);
    if (!changes.length) return;
    setUndo(changes.map((name) => [name, draft[name] || '', suggestions[name].value]));
    setDraft((current) => ({ ...current, ...Object.fromEntries(changes.map((name) => [name, suggestions[name].value])) }));
    setSelected((current) => current.filter((name) => !changes.includes(name)));
  }

  function undoChanges() {
    setDraft((current) => {
      const restored = { ...current };
      for (const [name, previous, applied] of undo) {
        if (restored[name] === applied) restored[name] = previous;
      }
      return restored;
    });
    setUndo(null);
  }

  return (
    <section className="space-y-3 rounded-md border border-border p-3" aria-label="Gemini field review">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy || disabled}
          onClick={() => setConfirm(true)}>
          {busy ? 'Reviewing fields…' : suggestions ? 'Review again with Gemini' : 'Fill with Gemini'}
        </Button>
        {undo && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={undoChanges}>Undo last apply</Button>}
      </div>
      {confirm && (
        <div className="space-y-2 text-sm">
          <p>This sends relevant scraped text to Google Gemini using your key. Check that the text is approved for sharing before continuing.</p>
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={disabled || busy} onClick={analyze}>Send to Gemini</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm">{error}</p>}
      {suggestions && (
        <>
          <Button type="button" size="sm" disabled={disabled || !selected.length} onClick={() => apply(selected)}>
            Apply selected{selected.length ? ` (${selected.length})` : ''}
          </Button>
          <ul className="divide-y divide-border">
            {fields.map(([name, label]) => {
              const suggestion = suggestions[name];
              const current = draft[name] || '';
              const changed = suggestion && suggestion.value !== current;
              return (
                <li key={name} className="space-y-1 py-2 text-sm">
                  <p className="font-medium">{label}</p>
                  <p className="break-words">Current: {current || 'Blank'}</p>
                  <p className="break-words">Gemini: {suggestion ? changed ? suggestion.value : 'Matches current value' : 'Couldn’t verify'}</p>
                  {suggestion && <p className="break-words text-xs text-muted-foreground">Source: {suggestion.evidence}</p>}
                  {changed && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={selected.includes(name)} disabled={disabled}
                          aria-label={`Select ${label} suggestion`} onChange={(event) => {
                            const checked = event.target.checked;
                            setSelected((list) => checked ? [...list, name] : list.filter((item) => item !== name));
                          }} />
                        Select
                      </label>
                      <Button type="button" size="xs" variant="outline" disabled={disabled}
                        onClick={() => apply([name])}>Use suggestion</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
