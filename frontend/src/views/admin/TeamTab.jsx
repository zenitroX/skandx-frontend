import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  createAdminUserApi,
  fetchScrapeTemplatesApi,
  inviteStaffApi,
  updateAdminUserApi,
  updateStaffCandidateAssignmentApi,
} from '../../data/api';

export default function TeamTab({
  teamUsers,
  loadingTeam,
  loadTeamUsers,
  teamError,
  setTeamError,
  newMember,
  setNewMember,
  creatingMember,
  setCreatingMember,
}) {
  const [templates, setTemplates] = useState([]);
  const [staffEmail, setStaffEmail] = useState('');
  const [templateIds, setTemplateIds] = useState([]);
  const [assignmentStatus, setAssignmentStatus] = useState('');
  const [assignmentError, setAssignmentError] = useState(false);
  const [working, setWorking] = useState(false);
  const [invites, setInvites] = useState({});

  async function inviteStaff(email) {
    setInvites((current) => ({ ...current, [email]: { pending: true } }));
    try {
      await inviteStaffApi(email);
      setInvites((current) => ({ ...current, [email]: { message: 'Invitation sent.' } }));
    } catch (error) {
      setInvites((current) => ({ ...current, [email]: { message: error.message, failed: true } }));
    }
  }

  async function loadTemplates() {
    setAssignmentError(false);
    try {
      const result = await fetchScrapeTemplatesApi();
      setTemplates(result.templates);
      setTemplateIds((selected) =>
        selected.filter((id) => result.templates.some((template) => template.id === id))
      );
      setAssignmentStatus(result.templates.length ? '' : 'No available templates.');
    } catch (error) {
      setAssignmentError(true);
      setAssignmentStatus(error.message);
    }
  }

  async function changeAssignment(operation) {
    setWorking(true);
    setAssignmentError(false);
    try {
      await updateStaffCandidateAssignmentApi({
        staff_email: staffEmail,
        template_ids: templateIds,
        operation,
      });
      setAssignmentStatus(
        operation === 'assign'
          ? 'Selected templates assigned.'
          : 'Selected template assignments removed.'
      );
    } catch (error) {
      setAssignmentError(true);
      setAssignmentStatus(error.message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="rounded-xl py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-dusty-border bg-brand-dusty-soft text-brand-dusty">
              <span className="material-icons-outlined size-4" aria-hidden="true">folder_open</span>
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-medium text-foreground">
                Staff template assignments
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Assign Zenscrape collector templates to verification staff accounts.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={staffEmail}
              onValueChange={(email) => {
                setStaffEmail(email);
                setAssignmentStatus('');
                setAssignmentError(false);
              }}
              disabled={working}
            >
              <SelectTrigger aria-label="Staff account" className="h-9 w-full sm:w-72 bg-card">
                <SelectValue placeholder="Choose staff" />
              </SelectTrigger>
              <SelectContent>
                {teamUsers
                  .filter((user) => user.is_active && user.role !== 'SUPER_ADMIN')
                  .map((user) => (
                    <SelectItem key={user.id} value={user.email}>
                      {user.full_name || user.email} · {user.role}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              disabled={working}
              onClick={loadTemplates}
            >
              Load templates
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-9"
              disabled={working || !staffEmail || !templateIds.length}
              onClick={() => changeAssignment('assign')}
            >
              Assign selected
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              disabled={working || !staffEmail || !templateIds.length}
              onClick={() => changeAssignment('remove')}
            >
              Remove
            </Button>
          </div>

          {!!templates.length && (
            <fieldset
              className="rounded-lg border border-border bg-card-subtle p-4"
              disabled={working}
            >
              <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Choose templates
              </legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {templates.map(({ id, name }) => {
                  const isChecked = templateIds.includes(id);
                  return (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                        isChecked
                          ? 'border-brand-navy-border bg-brand-navy-soft text-brand-navy font-medium'
                          : 'border-border bg-card text-foreground hover:bg-surface-hover'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="size-4 rounded border-input accent-primary"
                        checked={isChecked}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setTemplateIds((current) =>
                            checked
                              ? [...current, id]
                              : current.filter((value) => value !== id)
                          );
                        }}
                      />
                      <span className="truncate">{name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {assignmentStatus && (
            <p
              role={assignmentError ? 'alert' : 'status'}
              className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                assignmentError
                  ? 'border-destructive-border bg-destructive-soft text-destructive-soft-foreground'
                  : 'border-info-border bg-info-soft text-info-foreground'
              }`}
            >
              {assignmentStatus}
            </p>
          )}
        </div>
      </Card>

      <Card className="rounded-xl py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-navy-border bg-brand-navy-soft text-brand-navy">
              <span className="material-icons-outlined size-4" aria-hidden="true">group</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl font-medium text-foreground">
                  Staff &amp; Team Management
                </h2>
                <Badge variant="neutral" className="tabular-nums text-[11px]">
                  {teamUsers.length} Accounts
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-text-secondary">
                Manage verification officers, legal reviewers, and admin accounts in{' '}
                <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">
                  admin_users
                </code>
                .
              </p>
            </div>
          </div>
          <Button variant="outline" size="xs" onClick={loadTeamUsers} disabled={loadingTeam}>
            <span
              className={`material-icons-outlined size-3.5 ${loadingTeam ? 'animate-spin' : ''}`}
              aria-hidden="true"
            >
              refresh
            </span>
            Refresh
          </Button>
        </div>

        {teamError && (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive-soft-foreground"
          >
            {teamError}
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setCreatingMember(true);
            setTeamError('');
            try {
              await createAdminUserApi(newMember);
              setNewMember({
                full_name: '',
                email: '',
                role: 'VERIFICATION_OFFICER',
                phone: '',
              });
              await loadTeamUsers();
            } catch (err) {
              setTeamError(err instanceof Error ? err.message : 'Failed to add staff member');
            } finally {
              setCreatingMember(false);
            }
          }}
          className="fintech-toolbar grid grid-cols-1 gap-3 px-5 py-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(232px,1.45fr)_minmax(0,0.9fr)_auto] items-end"
        >
          <div className="space-y-1.5">
            <Label htmlFor="team-name" className="text-xs font-medium text-foreground">
              Full Name
            </Label>
            <Input
              id="team-name"
              value={newMember.full_name}
              onChange={(e) => setNewMember({ ...newMember, full_name: e.target.value })}
              placeholder="Priya Nair"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-email" className="text-xs font-medium text-foreground">
              Email
            </Label>
            <Input
              id="team-email"
              type="email"
              value={newMember.email}
              onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
              placeholder="name@company.com"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-role" className="text-xs font-medium text-foreground">
              Role
            </Label>
            <Select
              value={newMember.role}
              onValueChange={(val) => setNewMember({ ...newMember, role: val })}
            >
              <SelectTrigger id="team-role" className="h-9 w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</SelectItem>
                <SelectItem value="LEGAL_REVIEWER">LEGAL_REVIEWER</SelectItem>
                <SelectItem value="FIELD_EXECUTIVE">FIELD_EXECUTIVE</SelectItem>
                <SelectItem value="RELATIONSHIP_TEAM">RELATIONSHIP_TEAM</SelectItem>
                <SelectItem value="ACQUISITION_TEAM">ACQUISITION_TEAM</SelectItem>
                <SelectItem value="SUPER_ADMIN">SUPER_ADMIN</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team-phone" className="text-xs font-medium text-foreground">
              Phone
            </Label>
            <Input
              id="team-phone"
              value={newMember.phone}
              onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
              placeholder="+91 98400 ..."
            />
          </div>
          <Button
            type="submit"
            disabled={creatingMember}
            size="sm"
            className="h-9 w-full sm:col-span-2 xl:col-span-1 xl:w-auto"
          >
            <span className="material-icons-outlined size-3.5" aria-hidden="true">person_add_alt</span>
            {creatingMember ? 'Adding...' : 'Add Staff'}
          </Button>
        </form>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {teamUsers.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-10 text-center text-xs text-muted-foreground">
                  {loadingTeam ? 'Loading team accounts...' : 'No team accounts found.'}
                </TableCell>
              </TableRow>
            ) : (
              teamUsers.map((u) => {
                const inviteState = invites[u.email];
                const isActive = u.is_active !== false;
                return (
                  <TableRow key={u.id || u.email}>
                    <TableCell className="text-xs font-semibold text-foreground">
                      {u.full_name}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                    <TableCell>
                      <div className="space-y-1.5">
                        <Badge
                          variant={u.role === 'SUPER_ADMIN' ? 'info' : 'dusty'}
                          className="text-[11px]"
                        >
                          {u.role}
                        </Badge>
                        {u.is_active && u.role !== 'SUPER_ADMIN' && (
                          <div>
                            <Button
                              type="button"
                              variant="soft"
                              size="xs"
                              disabled={inviteState?.pending}
                              aria-label={`Send email invitation to ${u.email}`}
                              onClick={() => inviteStaff(u.email)}
                            >
                              <span className="material-icons-outlined size-3" aria-hidden="true">mail_outline</span>
                              {inviteState?.pending ? 'Sending…' : 'Send email invitation'}
                            </Button>
                            {inviteState?.message && (
                              <p
                                className={`mt-1 max-w-xs whitespace-normal text-xs font-medium ${
                                  inviteState.failed
                                    ? 'text-destructive-soft-foreground'
                                    : 'text-verified-foreground'
                                }`}
                                role={inviteState.failed ? 'alert' : 'status'}
                              >
                                {inviteState.message}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={isActive ? 'verified' : 'neutral'} className="text-[11px]">
                        <span className="fintech-badge-dot" />
                        {isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant={isActive ? 'outline' : 'soft'}
                        size="xs"
                        onClick={async () => {
                          try {
                            await updateAdminUserApi({ id: u.id, is_active: u.is_active === false });
                            await loadTeamUsers();
                          } catch (err) {
                            setTeamError(
                              err instanceof Error ? err.message : 'Failed to update status'
                            );
                          }
                        }}
                      >
                        {isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
