import React, { useEffect, useState } from 'react';
import { API_BASE } from '../data/api';
import './StaffDesk.css';

const labels = {
  SUPER_ADMIN: 'Super admin',
  STAFF: 'Staff (all three stages)',
  ACQUISITION_TEAM: 'Acquisition team',
  VERIFICATION_OFFICER: 'Verification officer',
  LEGAL_REVIEWER: 'Legal reviewer',
};
const pageSize = 25;

async function request(token, offset, data, signal) {
  const response = await fetch(`${API_BASE}/api/admin/staff-accounts${data ? '' : `?offset=${offset}`}`, {
    method: data ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
    signal,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || `Staff account request failed (HTTP ${response.status}).`);
  return body;
}

function RoleOptions({ roles }) {
  return roles.map((role) => <option key={role} value={role}>{labels[role] || role}</option>);
}

function AccountRow({ account, roles, templates, busy, self, onSave }) {
  return (
    <article className="admin-account-card">
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSave({ action: 'access', id: account.id, role: data.get('role'), active: data.get('active') === 'true' });
    }} style={{ borderBottom: '1px solid #E2E8F0', paddingBlock: 12 }}>
      <strong>{account.full_name}</strong>
      <p>{account.email}</p>
      {self ? <p>Super admin · Your current account</p> : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
          <label className="form-field">Role
            <select name="role" defaultValue={account.role}><RoleOptions roles={roles} /></select>
          </label>
          <label className="form-field">Access
            <select name="active" defaultValue={String(account.is_active)}>
              <option value="true">Active</option>
              <option value="false">Deactivated</option>
            </select>
          </label>
          <button className="btn btn-outline btn-sm" disabled={busy}>Save access</button>
        </div>
      )}
    </form>
    {templates && ['STAFF', 'ACQUISITION_TEAM'].includes(account.role) && (
      <form onSubmit={(event) => {
        event.preventDefault();
        const ids = new FormData(event.currentTarget).getAll('template').map(Number);
        onSave({ action: 'scraper_assignments', id: account.id, template_ids: ids });
      }} style={{ paddingBlock: 12 }}>
        <fieldset>
          <legend>Scraper assignments</legend>
          {templates.length ? templates.map((template) => (
            <label key={template.id} style={{ display: 'block' }}>
              <input type="checkbox" name="template" value={template.id}
                defaultChecked={account.zenscrape_template_ids?.includes(template.id)} /> {template.name}
            </label>
          )) : <p>No templates available in Zenscrape.</p>}
          <button className="btn btn-outline btn-sm" disabled={busy || !templates.length}>Save scraper assignments</button>
        </fieldset>
      </form>
    )}
    </article>
  );
}

export default function StaffAccounts({ session }) {
  const [offset, setOffset] = useState(0);
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    request(session.token, offset, null, controller.signal)
      .then(setState)
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [session.token, offset]);

  async function save(data) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { account } = await request(session.token, offset, data);
      if (data.action === 'invite') {
        setMessage(`Invitation sent to ${account.email}.`);
        if (offset) setOffset(0);
        else {
          try { setState(await request(session.token, 0)); }
          catch { setError('The invitation was sent. Reload this page to refresh the account list.'); }
        }
      } else {
        setState((current) => ({ ...current, accounts: current.accounts.map((row) => row.id === account.id ? { ...row, ...account } : row) }));
        setMessage(`Access updated for ${account.email}.`);
      }
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="container staff-account-settings" style={{ paddingBlock: 32 }}>
      <h1>Staff Accounts</h1>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {state && (state.invites_configured ? (
        <form onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = Object.fromEntries(new FormData(form));
          if (await save({ action: 'invite', ...data })) form.reset();
        }} style={{ marginBlock: 20 }}>
          <h2>Invite staff</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end' }}>
            <label className="form-field">Full name<input name="name" required maxLength={120} /></label>
            <label className="form-field">Email<input name="email" type="email" required maxLength={254} /></label>
            <label className="form-field">Role<select name="role" defaultValue="STAFF">
              <RoleOptions roles={state.roles} />
            </select></label>
            <button className="btn btn-gold" disabled={busy || loading}>Send invitation</button>
          </div>
        </form>
      ) : <p>Staff invitations require an invite redirect URL in the backend configuration.</p>)}
      {loading && <p>Loading staff accounts…</p>}
      {!loading && state && (
        <>
          {!state.accounts.length && <p>No linked staff accounts on this page.</p>}
          {state.accounts.map((account) => <AccountRow key={`${account.id}-${account.role}-${account.is_active}`}
            account={account} roles={state.roles} templates={state.scraper_templates} busy={busy}
            self={!session.token.startsWith('skandx-adm-') && account.email === session.email} onSave={save} />)}
          <div style={{ marginTop: 16 }}>
            <button className="btn btn-outline btn-sm" disabled={busy || offset === 0}
              onClick={() => setOffset(offset - pageSize)}>Previous</button>{' '}
            <button className="btn btn-outline btn-sm" disabled={busy || !state.has_more}
              onClick={() => setOffset(offset + pageSize)}>Next</button>
          </div>
        </>
      )}
    </section>
  );
}
