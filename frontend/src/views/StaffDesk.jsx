import { ClipboardCheck, Database, FilePlus2, Landmark, LogOut, Play, Search } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { API_BASE } from '../data/api';
import './StaffDesk.css';

const stages = [
  ['acquisition', 'Acquisition', 'ACQUISITION_TEAM'],
  ['verification', 'Verification', 'VERIFICATION_OFFICER'],
  ['legal', 'Legal review', 'LEGAL_REVIEWER'],
];
const fields = [
  ['property_title', 'Property title'], ['bank_name', 'Bank'],
  ['village_or_locality', 'Locality'], ['district', 'District'], ['state', 'State'],
  ['asset_reference', 'Survey, plot or door number'], ['source_pdf_url', 'Notice URL', 'url'],
  ['auction_date', 'Auction date and time (local time)', 'datetime-local'],
  ['reserve_price_inr', 'Reserve price (INR)', 'number'], ['emd_amount_inr', 'EMD (INR)', 'number'],
];
const pageSize = 25;
const failurePageSize = 20;
const historyPageSize = 10;
const candidatePageSize = 20;
const correctionFields = fields.filter(([name]) => [
  'property_title', 'village_or_locality', 'source_pdf_url', 'reserve_price_inr', 'emd_amount_inr',
].includes(name));
const formatInr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

async function request(token, payload, offset = 0, signal, importStatus = false, historyOffset = 0, location = '', published = false, attention = false, templateId = null) {
  const query = payload ? '' : importStatus
    ? importStatus === 'candidates' ? `?candidates=1&offset=${offset}&location=${encodeURIComponent(location)}&attention=${attention ? 1 : 0}${templateId == null ? '' : `&template_id=${templateId}`}`
      : `?import=1&offset=${offset}&history_offset=${historyOffset}${templateId == null ? '' : `&template_id=${templateId}`}`
    : `?offset=${offset}${published ? '&published=1' : ''}`;
  const response = await fetch(`${API_BASE}/api/admin/staff-workflow${query}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    method: payload ? 'POST' : 'GET',
    body: payload ? JSON.stringify(payload) : undefined,
    signal,
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(response.status === 401 ? 'Your staff session ended. Sign in again.' :
      body.message || body.error || 'The staff request failed.');
  }
  return body;
}

function FailedNotice({ notice, busy, active, canRetryPdf, onAction }) {
  const [mode, setMode] = useState(null);
  const source = notice.source_url;

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (await onAction({ action: mode, id: notice.id, ...values })) setMode(null);
  }

  return (
    <li style={{ marginBlock: 12, overflowWrap: 'anywhere' }}>
      <strong>Notice row {notice.row_number}</strong>
      <p>{notice.failure_reason}</p>
      {source && (/^https?:\/\//i.test(source)
        ? <a href={source} target="_blank" rel="noopener noreferrer">Open original notice</a>
        : <p>Original source {source}</p>)}
      {!source && <p>No source URL was returned.</p>}
      {notice.status === 'retrying' ? <p>Retry queued or running</p> : (
        <div style={{ marginTop: 8 }}>
          {mode ? (
            <form key={mode} onSubmit={submit}>
              {mode === 'retry' ? (
                <label className="form-field">PDF URL
                  <input type="url" name="url" defaultValue={/^https:\/\//i.test(source || '') ? source : ''}
                    required maxLength={2000} />
                </label>
              ) : (
                <label className="form-field">Reason for dismissal<textarea name="reason" required maxLength={1000} /></label>
              )}
              <button className="btn btn-gold btn-sm" disabled={busy || (mode === 'retry' && active)}>
                {mode === 'retry' ? 'Queue retry' : 'Confirm dismissal'}
              </button>{' '}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setMode(null)}>Cancel</button>
            </form>
          ) : (
            <>
              {canRetryPdf && <button type="button" className="btn btn-outline btn-sm" disabled={busy || active}
                onClick={() => setMode('retry')}>Retry notice</button>}{' '}
              <button type="button" className="btn btn-outline btn-sm" disabled={busy}
                onClick={() => setMode('dismiss')}>Dismiss</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function ImportNotices({ token, onComplete, template }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [offset, setOffset] = useState(0);
  const [historyOffset, setHistoryOffset] = useState(0);
  const job = state?.job;
  const active = job?.status === 'queued' || job?.status === 'running';
  const sourceBusy = active || state?.source_busy === true;

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const next = await request(token, null, offset, controller.signal, true, historyOffset, '', false, false, template?.id);
        if (sourceBusy && !next.source_busy && next.job?.status === 'completed') onComplete();
        setState(next);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      }
    }
    refresh();
    const timer = sourceBusy ? setInterval(refresh, 4000) : undefined;
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [sourceBusy, token, onComplete, offset, historyOffset, template?.id]);

  async function act(payload) {
    setStarting(true);
    setError('');
    try {
      const { job: queued } = await request(token, payload);
      setState((current) => ({
        ...current,
        job: queued || current.job,
        failures: current.failures?.flatMap((notice) => {
          if (notice.id !== payload.id) return [notice];
          return queued ? [{ ...notice, status: 'retrying' }] : [];
        }),
      }));
      if (!queued) setState(await request(token, null, offset, undefined, true, historyOffset, '', false, false, template?.id));
      return true;
    } catch (err) {
      setError(err.message);
      try {
        setState(await request(token, null, offset, undefined, true, historyOffset, '', false, false, template?.id));
      } catch {
        // Keep the start error visible.
      }
      return false;
    } finally {
      setStarting(false);
    }
  }

  if (!state && !error) return <p role="status">Loading template status...</p>;
  if (state?.enabled === false && !error) {
    return <p>This scraper template is currently unavailable.</p>;
  }
  return (
    <section className="staff-panel" id="staff-import">
      <div className="staff-section-heading">
        <div>
          <h2>{template?.name || 'Bankeauctions Tamil Nadu'}</h2>
          <p>Scan the next batch and stage new auctions for staff confirmation.</p>
        </div>
        <button className="btn btn-gold" onClick={() => act({ action: 'import', template_id: template?.id })}
          disabled={!state?.enabled || starting || sourceBusy}>
          <Play size={16} aria-hidden="true" /> {active ? 'Import in progress' : sourceBusy ? 'Waiting for active import' : job?.result?.notice_batch?.remaining > 0 ? 'Get next batch' : template ? 'Run selected template' : 'Run Tamil Nadu template'}
        </button>
      </div>
      {sourceBusy && !active && <p role="status">Another scraper import is running. This button will unlock when it finishes.</p>}
      {error && <p role="alert">{error}</p>}
      {job && <p role="status">
        {job.status === 'queued' && 'Queued'}
        {job.status === 'running' && (job.retry_notice_id ? 'Retrying notice' :
          job.run_id ? `Processing run ${job.run_id}` : 'Starting scraper')}
        {job.status === 'failed' && 'Import failed'}
        {job.status === 'completed' &&
          `Found ${job.result.found} · ${job.result.staged != null ? `Staged ${job.result.staged}` : `Added ${job.result.added}`} · Duplicates ${job.result.duplicates} · Failed ${job.result.failed} · Deferred ${job.result.deferred}`}
      </p>}
      {job?.result?.notice_batch && (
        <p>
          <strong>{job.result.notice_batch.total} matching notices on source</strong>
          {' | '}{job.result.notice_batch.checked} processed by scraper
          {' | '}{job.result.notice_batch.remaining} remaining
          {job.result.notice_batch.failed > 0 && <> {' | '}{job.result.notice_batch.failed} could not be read in this batch</>}
        </p>
      )}
      {job?.result?.staged != null && job.result.needs_attention != null && (
        <p>Staged in this run: {job.result.staged - job.result.needs_attention} in Imported candidates and {job.result.needs_attention} in Needs attention.</p>
      )}
      {job?.result?.deferred > 0 && <p>The import processed the first {job.result.row_limit || 25} rows. Filter the source template to include the remaining notices in a later run.</p>}
      {job?.result?.errors?.length > 0 && <ul>{job.result.errors.map((message, index) => (
        <li key={index}>{message}</li>
      ))}</ul>}
      {state?.enabled && <>
        <div className="staff-run-history">
          <h3>Run history</h3>
          {!state.history?.length && <p>No imports on this page.</p>}
          {!!state.history?.length && <div className="staff-history-scroll">
            <table className="staff-history-table">
              <thead><tr><th>Run</th><th>Requested</th><th>Status</th><th>Found</th><th>Staged</th><th>Duplicates</th><th>Issues</th></tr></thead>
              <tbody>{state.history.map((run) => (
                <tr key={run.id}>
                  <td>{run.run_id ? `#${run.run_id}` : 'Pending'}</td>
                  <td>{new Date(run.created_at).toLocaleString()}</td>
                  <td><span className="staff-status" data-decision={run.status}>{run.status}</span></td>
                  <td>{run.result?.found ?? '?'}</td>
                  <td>{run.result?.staged ?? run.result?.added ?? '?'}</td>
                  <td>{run.result?.duplicates ?? '?'}</td>
                  <td>{run.result?.errors?.length ? <details>
                    <summary>View issues</summary>
                    <ul>{run.result.errors.map((message, index) => <li key={index}>{message}</li>)}</ul>
                  </details> : run.status === 'completed' && !run.result?.failed && !run.result?.deferred ? 'None' : 'Pending'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>}
          {(historyOffset > 0 || state.has_more_history) && <div style={{ marginBlock: 8 }}>
            <button className="btn btn-outline btn-sm" disabled={historyOffset === 0}
              onClick={() => setHistoryOffset(historyOffset - historyPageSize)}>Newer runs</button>{' '}
            <button className="btn btn-outline btn-sm" disabled={!state.has_more_history}
              onClick={() => setHistoryOffset(historyOffset + historyPageSize)}>Older runs</button>
          </div>}
        </div>
        {!!state.failures?.length && <h3>Failed notices</h3>}
        {!!state.failures?.length && <ul>{state.failures.map((notice) => (
          <FailedNotice key={notice.id} notice={notice} busy={starting} active={active}
            canRetryPdf={state.can_retry_pdf} onAction={act} />
        ))}</ul>}
        {(offset > 0 || state.has_more_failures) && <>
          <button className="btn btn-outline btn-sm" disabled={starting || offset === 0}
            onClick={() => setOffset(offset - failurePageSize)}>Previous failed notices</button>{' '}
          <button className="btn btn-outline btn-sm" disabled={starting || !state.has_more_failures}
            onClick={() => setOffset(offset + failurePageSize)}>Next failed notices</button>
        </>}
      </>}
    </section>
  );
}

function auctionTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const candidateInputs = [...fields, ['source_listing_url', 'Original listing URL', 'url']];

function candidateValue(fields, name) {
  return name === 'auction_date' ? auctionTimeInput(fields[name]) : fields[name] ?? '';
}

function candidateTitle(candidate) {
  return candidate.fields.property_title || candidate.fields.property_type || 'Auction candidate';
}

function SourceData({ candidate }) {
  const [copyStatus, setCopyStatus] = useState('');
  const { raw_source: raw, ...prepared } = candidate.fields;
  const data = raw || prepared;
  const links = [
    ['Open original listing', prepared.source_listing_url],
    ['Open notice PDF', prepared.source_pdf_url],
  ].filter(([, href]) => /^https?:\/\//i.test(href || ''));

  async function copy(label, value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus(`Copied ${label}.`);
    } catch {
      setCopyStatus('Clipboard unavailable. Select the value and copy it manually.');
    }
  }

  return (
    <section className="staff-source-pane" aria-label="Scraped source data">
      <h3>{raw ? 'Raw scraped data' : 'Saved source fields'}</h3>
      {!raw && <p>This earlier import saved the mapped fields. Use the original source for missing details.</p>}
      <div className="staff-sources">
        {links.map(([label, href]) => (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
        ))}
      </div>
      <p className="staff-copy-status" role="status">{copyStatus}</p>
      <dl className="staff-source-values">
        {Object.entries(data).map(([name, value]) => {
          const label = name.replaceAll('_', ' ');
          const text = String(value);
          return (
            <div key={name}>
              <dt>{label}</dt>
              <dd>{text}</dd>
              <button className="btn btn-outline btn-sm" type="button" aria-label={`Copy ${label}`}
                onClick={() => copy(label, text)}>Copy</button>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function CandidateForm({ candidate, token, onConfirmed, onDismissed }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [values, setValues] = useState(() => Object.fromEntries(
    candidateInputs.map(([name]) => [name, candidateValue(candidate.fields, name)])
  ));
  const missingSource = !values.source_listing_url.trim() && !values.source_pdf_url.trim();
  const requiresLocationCheck = candidate.fields.location_review === 'needs_attention';

  async function dismiss() {
    if (!window.confirm('Dismiss this candidate from the location review queue?')) return;
    setBusy(true);
    setError('');
    try {
      await request(token, { action: 'dismiss_location_candidate', id: candidate.id });
      onDismissed();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      data.auction_date = new Date(data.auction_date).toISOString();
      await request(token, { ...data, action: 'confirm_candidate', id: candidate.id,
        location_confirmed: data.location_confirmed === 'on' });
      onConfirmed();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="staff-form-pane" aria-label="Property draft">
      <h3>Property draft</h3>
      <p>Confirm prefilled values against the source and complete the highlighted fields.</p>
      {missingSource && <p role="status">Add an original listing link or a notice PDF link.</p>}
      <form onSubmit={submit} className="staff-form-grid">
        {candidateInputs.map(([name, label, type = 'text']) => {
          const required = type !== 'url';
          const missing = !String(values[name]).trim() && (required || missingSource);
          return (
            <label className="form-field staff-draft-field" data-missing={missing} key={name}>
              <span>{label}{required && <small> Required</small>}</span>
              <input name={name} type={type} required={required} maxLength={type === 'url' ? 2000 : 240}
                value={values[name]} onChange={(event) => {
                  const value = event.target.value;
                  setValues((previous) => ({ ...previous, [name]: value }));
                }}
                min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined} />
            </label>
          );
        })}
        {requiresLocationCheck && (
          <label className="staff-location-confirm">
            <input type="checkbox" name="location_confirmed" required />
            I confirmed the property is in {candidate.fields.location_review_state || 'Tamil Nadu'} using the original source.
          </label>
        )}
        <button className="btn btn-gold" disabled={busy || missingSource}>Send to review queue</button>
        {requiresLocationCheck && (
          <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={dismiss}>
            Dismiss candidate
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}

function ImportedCandidates({ token, revision, onConfirmed, templateId }) {
  const [offset, setOffset] = useState(0);
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [reload, setReload] = useState(0);
  const [location, setLocation] = useState('');
  const [attention, setAttention] = useState(false);
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    request(token, null, offset, controller.signal, 'candidates', 0, location, false, attention, templateId)
      .then((result) => { if (!controller.signal.aborted) { setState(result); setCounts(result.counts ?? null); setError(''); } })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [token, offset, revision, location, attention, reload, templateId]);

  const candidate = state?.candidates.find((item) => item.id === selected);
  function changePage(nextOffset) {
    setSelected(null);
    setState(null);
    setOffset(nextOffset);
  }

  return (
    <section className="staff-panel" id="staff-candidates">
      {candidate ? <>
        <div className="staff-section-heading">
          <div>
            <h2>{candidateTitle(candidate)}</h2>
            <p>{candidate.source} ? Event {candidate.external_ref}</p>
          </div>
          <button className="btn btn-outline btn-sm" type="button"
            onClick={() => setSelected(null)}>Back to results</button>
        </div>
        <div className="staff-property-workspace" key={candidate.id}>
          <SourceData candidate={candidate} />
          <CandidateForm candidate={candidate} token={token} onDismissed={() => {
            setSelected(null);
            setReload((previous) => previous + 1);
          }} onConfirmed={() => {
            setSelected(null);
            onConfirmed();
          }} />
        </div>
      </> : <>
        <h2>{attention ? 'Needs attention' : 'Imported candidates'}</h2>
        <div className="staff-nav" role="group" aria-label="Candidate queues">
          <button type="button" aria-pressed={!attention} onClick={() => {
            if (attention) { changePage(0); setAttention(false); }
          }}>Imported candidates{counts && ` (${counts.imported})`}</button>
          <button type="button" aria-pressed={attention} onClick={() => {
            if (!attention) { changePage(0); setAttention(true); }
          }}>Needs attention{counts && ` (${counts.attention})`}</button>
        </div>
        <p>{attention ? 'The scraper could not confirm these addresses. Check the original source before sending a property to review.'
          : 'Open a property to compare the scraped data with its draft.'}</p>
        <form className="staff-location-filter" onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get('location')).trim();
          if (value !== location) {
            changePage(0);
            setLocation(value);
            setCounts(null);
          }
        }}>
          <label className="form-field">City or district
            <input name="location" defaultValue={location} maxLength={80} placeholder="All locations" />
          </label>
          <button className="btn btn-outline btn-sm">Filter results</button>
        </form>
        {!state && !error && <p role="status">Loading candidates...</p>}
        {error && <p role="alert">{error}</p>}
        {state && !state.candidates.length && <p>No candidates awaiting confirmation on this page.</p>}
        {state?.candidates.length > 0 && (
          <p>Showing {offset + 1} to {offset + state.candidates.length} pending candidates for this template{location ? ` matching ${location}` : ''}.</p>
        )}
        <ul className="staff-results">
          {state?.candidates.map((item) => {
            const scraped = item.fields;
            const missing = candidateInputs.filter(([name, , type]) =>
              type !== 'url' && !String(candidateValue(scraped, name)).trim()).length;
            const summary = [scraped.bank_name, scraped.village_or_locality || scraped.district,
              `Event ${item.external_ref}`].filter(Boolean).join(' · ');
            return (
              <li key={item.id}>
                <button type="button" onClick={() => setSelected(item.id)}>
                  <span><strong>{candidateTitle(item)}</strong><small>{summary}</small></span>
                  <span className="staff-status">{missing ? `${missing} fields missing` : 'Open draft'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {(offset > 0 || state?.has_more) && <>
          <button className="btn btn-outline btn-sm" disabled={offset === 0}
            onClick={() => changePage(offset - candidatePageSize)}>Previous candidates</button>{' '}
          <button className="btn btn-outline btn-sm" disabled={!state?.has_more}
            onClick={() => changePage(offset + candidatePageSize)}>Next candidates</button>
        </>}
      </>}
    </section>
  );
}

function ReviewForm({ id, revision, stage, label, review, busy, onSave }) {
  return (
    <form className="form-field" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSave({ action: 'review', id, revision, stage, ...Object.fromEntries(data) });
    }}>
      <strong>{label}</strong>
      {review && <small>{review.by} · {new Date(review.at).toLocaleString()}</small>}
      <select name="decision" aria-label={`${label} decision`} defaultValue={review?.decision || 'completed'}>
        <option value="completed">Completed</option>
        <option value="needs_changes">Needs changes</option>
      </select>
      <textarea name="notes" aria-label={`${label} notes`} maxLength={4000}
        placeholder="Review notes" defaultValue={review?.notes || ''} />
      <button disabled={busy} className="btn btn-outline btn-sm">Save {label.toLowerCase()}</button>
    </form>
  );
}

function CorrectionForm({ property, busy, onSave }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const changed = Object.fromEntries(correctionFields.flatMap(([name, , type]) => {
      const value = data.get(name).trim();
      const previous = String(property[name] ?? '');
      const same = type === 'number' ? value !== '' && Number(value) === Number(previous) : value === previous;
      return same ? [] : [[name, value]];
    }));
    if (Object.keys(changed).length === 0) {
      setError('Change at least one property field.');
      return;
    }
    setError('');
    if (await onSave({ action: 'correct', id: property.id, revision: property.staff_revision,
      fields: changed, reason: data.get('reason') })) setOpen(false);
  }

  if (!open) return <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>Correct listing</button>;
  return (
    <form onSubmit={submit} style={{ marginBlock: 12 }}>
      <div className="staff-form-grid">
        {correctionFields.map(([name, label, type = 'text']) => (
          <label className="form-field" key={name}>
            {label}
            <input name={name} type={type} defaultValue={property[name] ?? ''}
              min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined} />
          </label>
        ))}
      </div>
      <label className="form-field">Reason for correction<textarea name="reason" required maxLength={4000} /></label>
      <p>Saving reopens the checks affected by your changes.</p>
      {error && <p role="alert">{error}</p>}
      <button className="btn btn-gold btn-sm" disabled={busy}>Save correction</button>{' '}
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}

const checklist = [
  ['source_checked', 'Original auction source checked', 'ACQUISITION_TEAM'],
  ['auction_details_checked', 'Core auction details checked', 'VERIFICATION_OFFICER'],
  ['documents_reviewed', 'Auction documents reviewed', 'LEGAL_REVIEWER'],
  ['ec_reviewed', 'Encumbrance certificate reviewed', 'LEGAL_REVIEWER'],
  ['revenue_records_reviewed', 'Revenue records reviewed', 'LEGAL_REVIEWER'],
  ['physical_inspection_completed', 'Physical site inspection', 'VERIFICATION_OFFICER'],
  ['possession_assessed', 'Possession status assessed', 'VERIFICATION_OFFICER'],
  ['legal_review_completed', 'Legal title review', 'LEGAL_REVIEWER'],
];

const checklistLabels = { PENDING: 'Pending', COMPLETED: 'Checked', FLAGGED: 'Flagged' };

function PropertyChecklist({ property, canWork, busy, onSave }) {
  const [selected, setSelected] = useState(checklist[0][0]);
  const [feedback, setFeedback] = useState('');
  const checks = Object.fromEntries(Object.entries(property.verification_dimensions || {}).filter(([, item]) =>
    (item.staff_revision ?? property.staff_revision) === property.staff_revision));
  const [, label, role] = checklist.find(([key]) => key === selected);
  const current = checks[selected] || {};

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setFeedback('');
    if (await onSave({
      action: 'checklist', id: property.id, revision: property.staff_revision,
      item: selected, ...data,
    })) setFeedback('Checklist item saved.');
  }

  return (
    <details className="staff-checklist">
      <summary>Detailed verification checklist</summary>
      <p>Record the evidence for each check. Notes are visible only in the staff portal.</p>
      <div className="staff-checklist-grid">
        <ul className="staff-checklist-items" aria-label="Verification checklist items">
          {checklist.map(([key, title]) => (
            <li key={key}>
              <button type="button" aria-pressed={selected === key} onClick={() => {
                setSelected(key);
                setFeedback('');
              }}>
                {title}
                <span className="staff-status" data-decision={checks[key]?.status?.toLowerCase()}>
                  {checklistLabels[checks[key]?.status] || 'Pending'}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div>
          <h4>{label}</h4>
          {current.reviewed_at && <p>Saved {new Date(current.reviewed_at).toLocaleString()}</p>}
          {canWork(role) ? (
            <form className="staff-checklist-form" key={`${selected}-${current.reviewed_at || ''}`} onSubmit={submit}>
              <label className="form-field">Status
                <select name="status" defaultValue={current.status || 'PENDING'}>
                  {Object.entries(checklistLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
              </label>
              <label className="form-field">Evidence notes
                <textarea name="notes" maxLength={4000} defaultValue={current.notes || ''}
                  placeholder="Document, source reference, or inspection findings" />
              </label>
              <button className="btn btn-outline btn-sm" disabled={busy}>Save check</button>
            </form>
          ) : <p>{current.notes || 'No evidence recorded.'}</p>}
          {feedback && <p role="status">{feedback}</p>}
        </div>
      </div>
    </details>
  );
}

export default function StaffDesk({ session, onLogout }) {
  const [properties, setProperties] = useState([]);
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [publishedQueue, setPublishedQueue] = useState(false);
  const [scraperAccess, setScraperAccess] = useState(null);
  const [templateHash, setTemplateHash] = useState(() => window.location.hash);
  const selectedTemplate = scraperAccess?.templates?.find(
    (template) => templateHash === `#scraper-template-${template.id}`
  ) || scraperAccess?.templates?.[0] || null;
  const [scraperAccessError, setScraperAccessError] = useState('');
  const [activeTab, setActiveTab] = useState(() =>
    window.location.hash.startsWith('#scraper-template-') ||
    ['STAFF', 'ACQUISITION_TEAM'].includes(session.role) ? 'template' : 'queue');
  const refreshProperties = React.useCallback(() => {
    setOffset(0);
    setRevision((previous) => previous + 1);
  }, []);
  const isSuperAdmin = session.role === 'SUPER_ADMIN';
  const canWork = (specialist) => isSuperAdmin || session.role === 'STAFF' || session.role === specialist;
  const canImport = canWork('ACQUISITION_TEAM');
  const tabs = [
    ...(canImport ? [['template', 'Working Area']] : []),
    ['queue', 'Review queue'],
    ...(canImport ? [['manual', 'Add manually']] : []),
  ];

  useEffect(() => {
    if (!canImport) return;
    const controller = new AbortController();
    fetch(`${API_BASE}/api/admin/staff-workflow?templates=1`, {
      headers: { Authorization: `Bearer ${session.token}` }, signal: controller.signal,
    }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Could not load scraper templates.');
      setScraperAccess(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setScraperAccessError(error.message);
    });
    return () => controller.abort();
  }, [canImport, session.token]);

  useEffect(() => {
    function onHashChange() {
      const hash = window.location.hash;
      setTemplateHash(hash);
      if (hash.startsWith('#scraper-template-')) setActiveTab('template');
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  function showReviewQueue() {
    setPublishedQueue(false);
    refreshProperties();
    setActiveTab('queue');
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    request(session.token, null, offset, controller.signal, false, 0, '', publishedQueue)
      .then(({ properties: rows }) => setProperties(rows))
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [offset, session.token, revision, publishedQueue]);

  async function save(payload) {
    setBusy(true);
    setError('');
    try {
      const result = await request(session.token, payload);
      if (payload.action === 'review') {
        setProperties((rows) => rows.map((row) =>
          row.id === payload.id ? { ...row, staff_reviews: result.reviews } : row));
      } else if (payload.action === 'checklist') {
        setProperties((rows) => rows.map((row) => row.id === payload.id
          ? { ...row, verification_dimensions: result.verification_dimensions } : row));
      } else if (payload.action === 'correct') {
        setProperties((rows) => rows.map((row) =>
          row.id === payload.id ? { ...row, ...result.property } : row));
      } else if (payload.action === 'acquire' && offset !== 0) {
        setOffset(0);
      } else {
        const refreshed = await request(session.token, null, offset);
        setProperties(refreshed.properties);
      }
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addNotice(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    data.auction_date = new Date(data.auction_date).toISOString();
    if (await save({ action: 'acquire', ...data })) {
      form.reset();
      showReviewQueue();
    }
  }

  return (
    <section className="staff-workspace">
      <div className="staff-desk staff-console-layout">
        <aside className="staff-console-sidebar" aria-label="Staff workspace navigation">
          <div className="staff-console-brand"><Landmark size={20} aria-hidden="true" /> SKANDX</div>
          <nav aria-label="Staff workflow sections">
            {canImport && <>
              <p className="staff-sidebar-label">Working Area</p>
              <div className="staff-scraper-nav" aria-label="Scraper templates">
                {scraperAccess?.assignments_enabled ? (
                  scraperAccess.templates.length ? scraperAccess.templates.map((template) => (
                    <a key={template.id} href={`#scraper-template-${template.id}`}
                      onClick={() => setActiveTab('template')}
                      aria-current={activeTab === 'template' && selectedTemplate?.id === template.id ? 'page' : undefined}>
                      <Search size={16} aria-hidden="true" /> {template.name}
                    </a>
                  )) : <p>No templates assigned.</p>
                ) : scraperAccess && <button type="button" aria-pressed={activeTab === 'template'}
                  onClick={() => setActiveTab('template')}>
                  <Search size={16} aria-hidden="true" /> Bankeauctions Tamil Nadu
                </button>}
              </div>
            </>}
            <p className="staff-sidebar-label">Pipeline</p>
            {canImport && <button type="button" onClick={() => {
              setActiveTab('template');
              requestAnimationFrame(() => document.getElementById('staff-candidates')?.scrollIntoView());
            }}><Database size={16} aria-hidden="true" /> Imported candidates</button>}
            {tabs.filter(([key]) => key !== 'template').map(([key, label]) => {
              const Icon = key === 'queue' ? ClipboardCheck : FilePlus2;
              return <button key={key} type="button" aria-pressed={activeTab === key}
                aria-controls={`staff-tab-${key}`} onClick={() => setActiveTab(key)}>
                <Icon size={16} aria-hidden="true" /> {label}
              </button>;
            })}
          </nav>
          {!isSuperAdmin && <button type="button" className="staff-sidebar-logout" onClick={onLogout}>
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>}
        </aside>
        <div className="staff-console-main">
          <header className="staff-console-top">
            <span>Staff Workflow <span aria-hidden="true"> / </span>
              {activeTab === 'template' ? selectedTemplate?.name || 'Scraper' : activeTab === 'manual' ? 'Add manually' : 'Review queue'}</span>
            <span className="staff-console-account"><span className="staff-avatar" aria-hidden="true">
              {(session.name || session.email || 'S').split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()}
            </span>{session.name || session.email}</span>
          </header>
          <div className="staff-console-body">
          {error && <p role="alert">{error}</p>}
          {canImport && (
            <div className="staff-tab-content" id="staff-tab-template" hidden={activeTab !== 'template'}>
            <div className="staff-scraper-content">
              {scraperAccessError && <p role="alert">{scraperAccessError}</p>}
              {!scraperAccess && !scraperAccessError && <p role="status">Loading scraper access...</p>}
              {scraperAccess && (!scraperAccess.assignments_enabled || selectedTemplate) && (
                <div className="staff-scraper-content" key={selectedTemplate?.id ?? 'default'}
                  aria-label={selectedTemplate ? `${selectedTemplate.name} template page` : 'Scraper template page'}>
                  <ImportNotices template={selectedTemplate} token={session.token} onComplete={refreshProperties} />
                  <ImportedCandidates templateId={selectedTemplate?.id} token={session.token}
                    revision={revision} onConfirmed={showReviewQueue} />
                </div>
              )}
            </div>
          </div>
        )}
        {canImport && (
          <section className="staff-panel" id="staff-tab-manual" hidden={activeTab !== 'manual'}>
            <h2>Add auction notice manually</h2>
            <p>Enter one property using its original auction notice.</p>
            <form onSubmit={addNotice} className="staff-form-grid">
              {fields.map(([name, label, type = 'text']) => (
                <label className="form-field" key={name}>
                  {label}
                  <input name={name} type={type} required maxLength={type === 'url' ? 2000 : 240}
                    min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined} />
                </label>
              ))}
              <button className="btn btn-gold" disabled={busy}>Add to review queue</button>
            </form>
          </section>
        )}
        <section className="staff-panel" id="staff-tab-queue" hidden={activeTab !== 'queue'}>
          <div className="staff-section-heading">
            <h2>{publishedQueue ? 'Published property checklists' : 'Pending properties'}</h2>
            {isSuperAdmin && <button className="btn btn-outline btn-sm" disabled={busy || loading} onClick={() => {
              setPublishedQueue(!publishedQueue);
              setProperties([]);
              setOffset(0);
            }}>{publishedQueue ? 'Show pending properties' : 'Show published checklists'}</button>}
            <button className="btn btn-outline btn-sm" disabled={busy || loading} onClick={refreshProperties}>Refresh queue</button>
          </div>
          {loading && <p>Loading pending properties…</p>}
          {!loading && !error && properties.length === 0 && <p>No properties on this page.</p>}
          {!loading && properties.map((property) => {
            const reviews = property.staff_reviews || {};
            return (
              <article key={property.id} className="staff-property">
                <h3>{property.property_title}</h3>
                <p>{property.bank_name} · {property.village_or_locality} · {property.district}</p>
                <p>Reserve {formatInr.format(property.reserve_price_inr)} · EMD {formatInr.format(property.emd_amount_inr)}
                  {' · '}{new Date(property.auction_date).toLocaleString()}</p>
                <div className="staff-sources">
                {/^https?:\/\//i.test(property.source_pdf_url || '') && (
                  <a href={property.source_pdf_url} target="_blank" rel="noopener noreferrer">Open source notice</a>
                )}
                {/^https?:\/\//i.test(property.source_listing_url || '') && (
                  <a href={property.source_listing_url} target="_blank" rel="noopener noreferrer">Open original listing</a>
                )}
                </div>
                <PropertyChecklist key={property.staff_revision} property={property} canWork={canWork} busy={busy} onSave={save} />
                {!publishedQueue && canWork('VERIFICATION_OFFICER') && <div style={{ marginBlock: 12 }}>
                  <CorrectionForm key={property.staff_revision} property={property} busy={busy} onSave={save} />
                </div>}
                {!publishedQueue && <div className="staff-review-grid">
                  {stages.map(([stage, label, specialist]) => (
                    <div className="staff-review" key={stage}>
                      <p className="staff-status" data-decision={reviews[stage]?.decision}>{reviews[stage]?.decision === 'completed' ? 'Completed' :
                        reviews[stage]?.decision === 'needs_changes' ? 'Needs changes' : 'Pending'}</p>
                      {canWork(specialist) ? <ReviewForm key={property.staff_revision} id={property.id}
                        revision={property.staff_revision} stage={stage} label={label}
                        review={reviews[stage]} busy={busy} onSave={save} /> : <strong>{label}</strong>}
                    </div>
                  ))}
                </div>}
                {!publishedQueue && isSuperAdmin && stages.every(([stage]) => reviews[stage]?.decision === 'completed') && (
                  <button className="btn btn-gold" disabled={busy}
                    onClick={() => save({ action: 'publish', id: property.id })}>Publish property</button>
                )}
              </article>
            );
          })}
          <button className="btn btn-outline btn-sm" disabled={busy || loading || offset === 0}
            onClick={() => setOffset(offset - pageSize)}>Previous</button>{' '}
          <button className="btn btn-outline btn-sm" disabled={busy || loading || properties.length < pageSize}
            onClick={() => setOffset(offset + pageSize)}>Next</button>
        </section>
          </div>
        </div>
      </div>
    </section>
  );
}
