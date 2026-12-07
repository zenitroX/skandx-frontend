import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fetchStaffCandidatesApi, fetchStaffCandidateTemplatesApi, reviewStaffCandidateApi } from '@/data/api';
import './StaffDesk.css';

const draftFields = [
  ['property_title', 'Property title'], ['bank_name', 'Bank'], ['property_type', 'Property type'],
  ['location', 'Locality'], ['district', 'District'], ['state', 'State'],
  ['asset_reference', 'Survey, patta or door number'], ['reserve_price', 'Reserve price'],
  ['emd', 'EMD'], ['auction_date', 'Auction date'], ['submission_date', 'Submission deadline'],
  ['property_description', 'Property description'], ['source_listing_url', 'Original listing URL'],
  ['source_pdf_url', 'Notice PDF URL'],
];

const required = new Set(['property_title', 'bank_name', 'location', 'state', 'asset_reference',
  'reserve_price', 'emd', 'auction_date']);

export default function StaffWorkspace({ onConfirmed, allowAll = false, readOnly = false }) {
  const [candidates, setCandidates] = useState(null);
  const [templates, setTemplates] = useState(null);
  const [templateId, setTemplateId] = useState(allowAll ? 'all' : '');
  const [templateError, setTemplateError] = useState('');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [attention, setAttention] = useState(false);
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [copyStatus, setCopyStatus] = useState('');
  const [draft, setDraft] = useState({});
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewStatus, setReviewStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchStaffCandidateTemplatesApi(controller.signal).then(({ templates: items }) => {
      if (controller.signal.aborted) return;
      setTemplates(items);
      setTemplateError('');
      setTemplateId((current) => items.some((item) => String(item.id) === current) || current === 'all'
        ? current : allowAll ? 'all' : '');
    }).catch((err) => {
      if (!controller.signal.aborted) setTemplateError(err.message);
    });
    return () => controller.abort();
  }, [revision, allowAll]);

  useEffect(() => {
    if (!templateId) return undefined;
    const controller = new AbortController();
    fetchStaffCandidatesApi(controller.signal, templateId === 'all' ? '' : templateId).then(({ candidates: rows }) => {
      if (controller.signal.aborted) return;
      setCandidates(rows);
      setError('');
    }).catch((err) => {
      if (!controller.signal.aborted) {
        setCandidates(null);
        setSelected(null);
        setError(err.message);
      }
    });
    return () => controller.abort();
  }, [revision, templateId]);

  const candidate = candidates?.find(({ id }) => id === selected);
  const matching = candidates?.filter((item) => (
    (!attention || item.needs_location_review)
    && [item.external_ref, item.draft_fields.property_title, item.draft_fields.location, item.draft_fields.district]
      .some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()))
  ));

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus('Copied.');
    } catch {
      setCopyStatus('Copy unavailable. Select the source value to copy it.');
    }
  }

  async function review(operation) {
    setSaving(true);
    setReviewStatus('');
    try {
      await reviewStaffCandidateApi({
        candidate_id: selected, operation, fields: draft, location_confirmed: locationConfirmed,
      });
      setCandidates((previous) => previous.filter(({ id }) => id !== selected));
      setSelected(null);
      setReviewStatus(operation === 'confirm' ? 'Sent to Staff Verification.' : 'Candidate dismissed.');
      toast.success(operation === 'confirm' ? 'Sent to Staff Verification' : 'Candidate dismissed');
      if (operation === 'confirm' && onConfirmed) {
        await onConfirmed().catch(() => {
          const message = 'The draft was saved. Reload the page to refresh Staff Verification.';
          setReviewStatus(message);
          toast.info(message);
        });
      }
    } catch (err) {
      setReviewStatus(err.message);
      toast.error('Could not save candidate', { description: err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="staff-panel">
      <div className="space-y-4">
        <div className="staff-section-heading">
          <h2 className="text-xl font-semibold">Staff Workspace</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={templateId} disabled={saving} onValueChange={(value) => {
              if (value === templateId) return;
              setTemplateId(value);
              setSelected(null);
              setCandidates(null);
              setError('');
              setReviewStatus('');
            }}>
              <SelectTrigger aria-label="Candidate template"><SelectValue placeholder="Choose a template" /></SelectTrigger>
              <SelectContent>
                {allowAll && <SelectItem value="all">All templates</SelectItem>}
                {templates?.map((item) => <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" disabled={saving} onClick={() => setRevision((value) => value + 1)}>Refresh</Button>
          </div>
        </div>
        {templateError && <p role="alert">{templateError}</p>}
        {!allowAll && !templates && !templateError && <p role="status">Loading templates…</p>}
        {!allowAll && templates?.length === 0 && <p>No templates assigned.</p>}
        {!templateId && !!templates?.length && <p>Choose a template to see its candidates.</p>}
        {error && <p role="alert">{error}</p>}
        {reviewStatus && <p role="status">{reviewStatus}</p>}
        {templateId && !candidates && !error && <p role="status">Loading candidates…</p>}
        {!!templateId && (candidate ? (
          <>
            <Button variant="outline" onClick={() => setSelected(null)}>Back to candidates</Button>
            <div className="staff-property-workspace">
              <section className="staff-source-pane space-y-3">
                <h3 className="font-semibold">Raw scraped data</h3>
                <p>Event {candidate.external_ref} · Zenscrape run {candidate.zenscrape_run_id}</p>
                {candidate.needs_location_review && <Badge variant="outline">Location needs attention</Badge>}
                <div className="staff-sources">
                  {[
                    ['source_listing_url', 'Open original listing'],
                    ['source_pdf_url', 'Open notice PDF'],
                  ].map(([field, label]) => {
                    const href = candidate.draft_fields[field];
                    return /^https?:\/\//i.test(href || '') && (
                      <a key={field} className="underline" href={href} target="_blank" rel="noreferrer">{label}</a>
                    );
                  })}
                </div>
                <p className="staff-copy-status" role="status">{copyStatus}</p>
                <dl className="staff-source-values">
                  {Object.entries(candidate.raw_fields).map(([field, value]) => (
                    <div key={field} className="py-2">
                      <dt className="font-medium">{field.replaceAll('_', ' ')}</dt>
                      <dd className="flex items-start justify-between gap-3 break-all">
                        <span>{value}</span>
                        <Button size="sm" variant="outline" onClick={() => copy(value)} aria-label={`Copy ${field}`}>Copy</Button>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section className="staff-form-pane">
              <h3 className="font-semibold">Property draft</h3>
              <form noValidate className="staff-form-grid" onSubmit={(event) => {
                event.preventDefault();
                if (readOnly) return;
                const invalid = event.currentTarget.querySelector(':invalid');
                if (invalid) {
                  const label = draftFields.find(([name]) => name === invalid.name)?.[1] || 'Location confirmation';
                  toast.error(`Check ${label}`, { description: invalid.validationMessage });
                  invalid.reportValidity();
                  return;
                }
                review('confirm');
              }}>
                {draftFields.map(([field, label]) => (
                  <label key={field} className="staff-draft-field block space-y-1"
                    data-missing={required.has(field) && !draft[field]?.trim()}>
                    <span className="font-medium">{label} {required.has(field) && !draft[field]?.trim()
                      && <Badge variant="outline">Required</Badge>}</span>
                    <Input name={field} readOnly={readOnly} required={required.has(field)} type={field.endsWith('_url') ? 'url' : 'text'}
                      placeholder={field.endsWith('_date') ? '2026-12-31T10:00:00+05:30' : undefined}
                      value={draft[field] || ''} onChange={(event) => {
                        const value = event.target.value;
                        setDraft((previous) => ({ ...previous, [field]: value }));
                      }} />
                  </label>
                ))}
                {candidate.needs_location_review && !readOnly && (
                  <label className="staff-location-confirm">
                    <input type="checkbox" checked={locationConfirmed} required
                      onChange={(event) => setLocationConfirmed(event.target.checked)} />
                    I verified the property location against the original source.
                  </label>
                )}
                {!readOnly && <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={saving}>{saving ? 'Sending…' : 'Send to Staff Verification'}</Button>
                  {candidate.needs_location_review && <Button type="button" variant="outline" disabled={saving}
                    onClick={() => { if (window.confirm('Dismiss this location candidate?')) review('dismiss'); }}>
                    Dismiss candidate
                  </Button>}
                </div>}
              </form>
              </section>
            </div>
          </>
        ) : (
          <>
            <div className="staff-nav" role="group" aria-label="Candidate queues">
              <button type="button" aria-pressed={!attention} onClick={() => setAttention(false)}>Imported Candidates</button>
              <button type="button" aria-pressed={attention} onClick={() => setAttention(true)}>Needs Attention</button>
              <Input className="max-w-xs" aria-label="Filter candidates" placeholder="Filter by title, event or location"
                value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            {matching?.length === 0 && <p>No matching candidates.</p>}
            <ul className="divide-y">
              {matching?.map((item) => (
                <li key={item.id} className="staff-candidate flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{item.draft_fields.property_title || `Event ${item.external_ref}`}</p>
                    <p className="text-sm text-muted-foreground">{item.draft_fields.location || 'Location missing'}</p>
                  </div>
                  <Button variant="outline" onClick={() => {
                    setCopyStatus('');
                    setReviewStatus('');
                    setDraft({ ...item.draft_fields });
                    setLocationConfirmed(false);
                    setSelected(item.id);
                  }}>Open</Button>
                </li>
              ))}
            </ul>
          </>
        ))}
      </div>
    </section>
  );
}
