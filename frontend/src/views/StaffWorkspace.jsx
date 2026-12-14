import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AUCTION_FILTERS, FETCHED_FILTERS, SORT_OPTIONS, auctionStatus, fetchedAt, fetchedCounts, fetchedDayLabel,
  fetchedTimeLabel, filterCandidates,
} from '@/lib/candidateFilters';
import { fetchStaffCandidatesApi, fetchStaffCandidateTemplatesApi, reviewStaffCandidateApi } from '@/data/api';
import StaffGeminiSuggestions from './StaffGeminiSuggestions';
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
  const [fetchedFilter, setFetchedFilter] = useState('all');
  const [auctionFilter, setAuctionFilter] = useState('all');
  const [sortBy, setSortBy] = useState('fetched');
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
  const searched = candidates?.filter((item) => (
    (!attention || item.needs_location_review)
    && [item.external_ref, item.draft_fields.property_title, item.draft_fields.location, item.draft_fields.district,
      item.draft_fields.bank_name]
      .some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()))
  ));
  const counts = fetchedCounts(searched);
  const matching = searched && filterCandidates(searched, { fetched: fetchedFilter, auction: auctionFilter, sort: sortBy });
  const filtersActive = fetchedFilter !== 'all' || auctionFilter !== 'all';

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
      const result = await reviewStaffCandidateApi({
        candidate_id: selected, operation, fields: draft, location_confirmed: locationConfirmed,
      });
      setCandidates((previous) => previous.filter(({ id }) => id !== selected));
      setSelected(null);
      setReviewStatus(operation === 'confirm' ? 'Sent to Staff Verification.' : 'Candidate dismissed.');
      toast.success(operation === 'confirm' ? 'Sent to Staff Verification' : 'Candidate dismissed');
      if (operation === 'confirm' && onConfirmed) {
        await onConfirmed(result.property_id).catch(() => {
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
        <div className="staff-section-heading border-b border-border pb-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-navy-border bg-brand-navy-soft text-brand-navy">
              <span className="material-icons-outlined size-4" aria-hidden="true">description</span>
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-medium text-foreground">Staff Workspace</h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Inspect scraped bank notices side by side and prepare verified property drafts.
              </p>
            </div>
          </div>
          <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
            <Select value={templateId} disabled={saving} onValueChange={(value) => {
              if (value === templateId) return;
              setTemplateId(value);
              setSelected(null);
              setCandidates(null);
              setError('');
              setReviewStatus('');
            }}>
              <SelectTrigger aria-label="Candidate template" className="h-9 w-full sm:w-56 bg-card">
                <SelectValue placeholder="Choose a template" />
              </SelectTrigger>
              <SelectContent>
                {allowAll && <SelectItem value="all">All templates</SelectItem>}
                {templates?.map((item) => <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-9" disabled={saving} onClick={() => setRevision((value) => value + 1)}>
              <span className="material-icons-outlined size-3.5" aria-hidden="true">refresh</span>
              Refresh
            </Button>
          </div>
        </div>

        {templateError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive-soft-foreground"
          >
            <span className="material-icons-outlined size-4 shrink-0" aria-hidden="true">error_outline</span>
            <span>{templateError}</span>
          </div>
        )}
        {!allowAll && !templates && !templateError && (
          <p role="status" className="rounded-lg border border-border bg-card-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
            Loading templates…
          </p>
        )}
        {!allowAll && templates?.length === 0 && (
          <p className="rounded-lg border border-brand-beige-border bg-brand-beige px-3.5 py-3 text-xs font-medium text-brand-beige-foreground">
            No templates assigned.
          </p>
        )}
        {!templateId && !!templates?.length && (
          <p className="rounded-lg border border-border bg-card-subtle px-3.5 py-3 text-xs text-muted-foreground">
            Choose a template to see its candidates.
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive-soft-foreground"
          >
            <span className="material-icons-outlined size-4 shrink-0" aria-hidden="true">error_outline</span>
            <span>{error}</span>
          </div>
        )}
        {reviewStatus && (
          <p
            role="status"
            className="rounded-lg border border-info-border bg-info-soft px-3.5 py-2.5 text-xs font-medium text-info-foreground"
          >
            {reviewStatus}
          </p>
        )}
        {templateId && !candidates && !error && (
          <p role="status" className="rounded-lg border border-border bg-card-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
            Loading candidates…
          </p>
        )}

        {!!templateId && (candidate ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
                <span className="material-icons-outlined size-3.5" aria-hidden="true">arrow_back</span>
                Back to candidates
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral" className="font-mono text-[11px]">
                  Event {candidate.external_ref} · Run {candidate.zenscrape_run_id}
                </Badge>
                {candidate.needs_location_review && (
                  <Badge variant="pending" className="text-[11px]">
                    Location needs attention
                  </Badge>
                )}
              </div>
            </div>

            <div className="staff-property-workspace">
              <section className="staff-source-pane space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                  <div>
                    <h3 className="font-serif text-lg font-medium text-foreground">Raw scraped data</h3>
                    <p className="text-xs text-muted-foreground">
                      Event {candidate.external_ref} · Zenscrape run {candidate.zenscrape_run_id}
                    </p>
                  </div>
                  {candidate.needs_location_review && (
                    <Badge variant="pending" className="text-[11px]">Location needs attention</Badge>
                  )}
                </div>

                <div className="staff-sources">
                  {[
                    ['source_listing_url', 'Open original listing'],
                    ['source_pdf_url', 'Open notice PDF'],
                  ].map(([field, label]) => {
                    const href = candidate.draft_fields[field];
                    return /^https?:\/\//i.test(href || '') && (
                      <a key={field} href={href} target="_blank" rel="noreferrer">
                        <span>{label}</span>
                        <span className="material-icons-outlined size-3.5 shrink-0" aria-hidden="true">open_in_new</span>
                      </a>
                    );
                  })}
                </div>

                {!readOnly && (
                  <StaffGeminiSuggestions key={candidate.id} candidateId={candidate.id}
                    fields={draftFields} draft={draft} setDraft={setDraft} disabled={saving} />
                )}

                <p className="staff-copy-status text-xs font-medium text-verified-foreground" role="status">
                  {copyStatus}
                </p>

                <dl className="staff-source-values">
                  {Object.entries(candidate.raw_fields).map(([field, value]) => (
                    <div key={field}>
                      <dt>{field.replaceAll('_', ' ')}</dt>
                      <dd className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{value}</span>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => copy(value)}
                          aria-label={`Copy ${field}`}
                          className="shrink-0"
                        >
                          <span className="material-icons-outlined size-3" aria-hidden="true">content_copy</span>
                          Copy
                        </Button>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="staff-form-pane">
                <div className="border-b border-border pb-2.5">
                  <h3 className="font-serif text-lg font-medium text-foreground">Property draft</h3>
                  <p className="text-xs text-muted-foreground">
                    Fields highlighted in amber require values before confirming.
                  </p>
                </div>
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
                  {draftFields.map(([field, label]) => {
                    const isMissing = required.has(field) && !draft[field]?.trim();
                    return (
                      <label key={field} className="staff-draft-field block space-y-1.5" data-missing={isMissing}>
                        <span className="flex items-center justify-between gap-2 text-xs font-medium text-foreground">
                          <span>{label}</span>
                          {isMissing && <Badge variant="pending" className="text-[10px]">Required</Badge>}
                        </span>
                        <Input
                          name={field}
                          readOnly={readOnly}
                          required={required.has(field)}
                          type={field.endsWith('_url') ? 'url' : 'text'}
                          placeholder={field.endsWith('_date') ? '2026-12-31T10:00:00+05:30' : undefined}
                          value={draft[field] || ''}
                          onChange={(event) => {
                            const value = event.target.value;
                            setDraft((previous) => ({ ...previous, [field]: value }));
                          }}
                        />
                      </label>
                    );
                  })}
                  {candidate.needs_location_review && !readOnly && (
                    <label className="staff-location-confirm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 rounded border-input accent-primary"
                        checked={locationConfirmed}
                        required
                        onChange={(event) => setLocationConfirmed(event.target.checked)}
                      />
                      <span>I verified the property location against the original source.</span>
                    </label>
                  )}
                  {!readOnly && (
                    <div className="col-span-full flex flex-wrap gap-2 border-t border-border pt-3">
                      <Button type="submit" size="sm" disabled={saving}>
                        {saving ? 'Sending…' : 'Send to Staff Verification'}
                      </Button>
                      {candidate.needs_location_review && (
                        <Button
                          type="button"
                          variant="destructive-outline"
                          size="sm"
                          disabled={saving}
                          onClick={() => { if (window.confirm('Dismiss this location candidate?')) review('dismiss'); }}
                        >
                          Dismiss candidate
                        </Button>
                      )}
                    </div>
                  )}
                </form>
              </section>
            </div>
          </>
        ) : (
          <>
            <div className="staff-nav justify-between gap-3" role="group" aria-label="Candidate queues">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={!attention} onClick={() => setAttention(false)}>
                  Imported Candidates
                </button>
                <button type="button" aria-pressed={attention} onClick={() => setAttention(true)}>
                  Needs Attention
                </button>
              </div>
              <div className="relative w-full sm:max-w-xs">
                <span
                  className="material-icons-outlined pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                >
                  search
                </span>
                <Input
                  className="pl-9 bg-card"
                  aria-label="Filter candidates"
                  placeholder="Filter by title, event or location"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div className="staff-nav gap-1.5" role="group" aria-label="Fetched">
                <span className="mr-1 text-xs font-medium text-muted-foreground">Fetched:</span>
                {FETCHED_FILTERS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={fetchedFilter === key} onClick={() => setFetchedFilter(key)}>
                    {label}
                    <span className="tabular-nums text-[11px] opacity-70">{counts[key]}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select value={auctionFilter} onValueChange={setAuctionFilter}>
                  <SelectTrigger aria-label="Auction date filter" className="h-9 w-full sm:w-52 bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUCTION_FILTERS.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger aria-label="Sort candidates" className="h-9 w-full sm:w-56 bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_OPTIONS.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {matching && (
              <p className="text-xs text-muted-foreground" aria-live="polite">
                Showing {matching.length} of {candidates.length} candidates
                {filtersActive && (
                  <button
                    type="button"
                    className="ml-2 font-medium text-foreground underline underline-offset-2"
                    onClick={() => { setFetchedFilter('all'); setAuctionFilter('all'); }}
                  >
                    Clear filters
                  </button>
                )}
              </p>
            )}
            {matching?.length === 0 && (
              <p className="rounded-lg border border-border bg-card-subtle py-8 text-center text-xs text-muted-foreground">
                No matching candidates.
              </p>
            )}
            <ul className="space-y-2.5">
              {matching?.map((item, index) => {
                const fetched = fetchedAt(item);
                const day = fetchedDayLabel(fetched);
                const showDay = sortBy === 'fetched' && (index === 0 || fetchedDayLabel(fetchedAt(matching[index - 1])) !== day);
                const auction = auctionStatus(item);
                return (
                <li key={item.id} className="space-y-2.5">
                  {showDay && (
                    <h3 className="pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Fetched {day}
                    </h3>
                  )}
                <div className="staff-candidate flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {item.draft_fields.property_title || `Event ${item.external_ref}`}
                      </p>
                      {item.needs_location_review && (
                        <Badge variant="pending" className="text-[10px]">
                          Needs Attention
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.draft_fields.location || 'Location missing'}
                      {item.external_ref ? ` · Event ${item.external_ref}` : ''}
                      {item.draft_fields.bank_name ? ` · ${item.draft_fields.bank_name}` : ''}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                      <span>
                        Fetched {day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`}
                        {fetched ? `, ${fetchedTimeLabel(fetched)}` : ''}
                        {item.scrape_run_id ? ` · Run ${String(item.scrape_run_id).slice(0, 8)}` : ''}
                      </span>
                      <Badge
                        variant={{ passed: 'danger', soon: 'pending', upcoming: 'verified', missing: 'neutral' }[auction.state]}
                        className="text-[10px]"
                      >
                        {auction.date
                          ? `${auction.state === 'passed' ? 'Auction was' : 'Auction'} ${auction.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
                          : 'No auction date'}
                      </Badge>
                    </p>
                  </div>
                  <Button
                    variant="soft"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      setCopyStatus('');
                      setReviewStatus('');
                      setDraft({ ...item.draft_fields });
                      setLocationConfirmed(false);
                      setSelected(item.id);
                    }}
                  >
                    Open
                  </Button>
                </div>
                </li>
                );
              })}
            </ul>
          </>
        ))}
      </div>
    </section>
  );
}
