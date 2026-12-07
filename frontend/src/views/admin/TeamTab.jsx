import React, { useState } from 'react';
import { RefreshCw, UserPlus } from 'lucide-react';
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
  createAdminUserApi, fetchScrapeTemplatesApi, inviteStaffApi, updateAdminUserApi, updateStaffCandidateAssignmentApi,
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
    try {
      const result = await fetchScrapeTemplatesApi();
      setTemplates(result.templates);
      setTemplateIds((selected) => selected.filter((id) => result.templates.some((template) => template.id === id)));
      setAssignmentStatus(result.templates.length ? '' : 'No available templates.');
    } catch (error) {
      setAssignmentStatus(error.message);
    }
  }

  async function changeAssignment(operation) {
    setWorking(true);
    try {
      await updateStaffCandidateAssignmentApi({ staff_email: staffEmail, template_ids: templateIds, operation });
      setAssignmentStatus(operation === 'assign' ? 'Selected templates assigned.' : 'Selected template assignments removed.');
    } catch (error) {
      setAssignmentStatus(error.message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3 p-5">
        <h2 className="font-serif text-xl font-medium">Staff template assignments</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={staffEmail} onValueChange={(email) => { setStaffEmail(email); setAssignmentStatus(''); }} disabled={working}>
            <SelectTrigger aria-label="Staff account"><SelectValue placeholder="Choose staff" /></SelectTrigger>
            <SelectContent>
              {teamUsers.filter((user) => user.is_active && user.role !== 'SUPER_ADMIN')
                .map((user) => <SelectItem key={user.id} value={user.email}>{user.full_name || user.email} · {user.role}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" disabled={working} onClick={loadTemplates}>Load templates</Button>
          <Button type="button" disabled={working || !staffEmail || !templateIds.length} onClick={() => changeAssignment('assign')}>Assign selected</Button>
          <Button type="button" variant="outline" disabled={working || !staffEmail || !templateIds.length}
            onClick={() => changeAssignment('remove')}>Remove</Button>
        </div>
        {!!templates.length && (
          <fieldset className="grid gap-2 sm:grid-cols-2" disabled={working}>
            <legend className="mb-2 text-sm font-medium">Choose templates</legend>
            {templates.map(({ id, name }) => (
              <label key={id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={templateIds.includes(id)} onChange={(event) => {
                  const checked = event.target.checked;
                  setTemplateIds((current) => checked ? [...current, id] : current.filter((value) => value !== id));
                }} />
                {name}
              </label>
            ))}
          </fieldset>
        )}
        {assignmentStatus && <p role="status">{assignmentStatus}</p>}
      </Card>
      <Card className="rounded-lg py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="font-serif text-xl font-medium text-foreground">
              Staff &amp; Team Management
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage verification officers, legal reviewers, and admin accounts in admin_users.
            </p>
          </div>
          <Button variant="outline" size="xs" onClick={loadTeamUsers} disabled={loadingTeam}>
            <RefreshCw className={`size-3.5 ${loadingTeam ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {teamError && (
          <div className="mx-5 mt-4 rounded-md border border-destructive-border bg-destructive-soft px-3 py-2 text-xs text-destructive">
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
              setNewMember({ full_name: '', email: '', role: 'VERIFICATION_OFFICER', phone: '' });
              await loadTeamUsers();
            } catch (err) {
              setTeamError(err instanceof Error ? err.message : 'Failed to add staff member');
            } finally {
              setCreatingMember(false);
            }
          }}
          className="grid gap-3 border-b border-border bg-secondary/20 px-5 py-4 sm:grid-cols-5 items-end"
        >
          <div className="space-y-1">
            <Label htmlFor="team-name" className="text-xs">Full Name</Label>
            <Input
              id="team-name"
              value={newMember.full_name}
              onChange={(e) => setNewMember({ ...newMember, full_name: e.target.value })}
              placeholder="Priya Nair"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="team-email" className="text-xs">Email</Label>
            <Input
              id="team-email"
              type="email"
              value={newMember.email}
              onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
              placeholder="staff@skandx.com"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="team-role" className="text-xs">Role</Label>
            <Select
              value={newMember.role}
              onValueChange={(val) => setNewMember({ ...newMember, role: val })}
            >
              <SelectTrigger id="team-role">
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
          <div className="space-y-1">
            <Label htmlFor="team-phone" className="text-xs">Phone</Label>
            <Input
              id="team-phone"
              value={newMember.phone}
              onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
              placeholder="+91 98400 ..."
            />
          </div>
          <Button type="submit" disabled={creatingMember} size="sm">
            <UserPlus className="size-3.5" />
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
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  {loadingTeam ? 'Loading team accounts...' : 'No team accounts found.'}
                </TableCell>
              </TableRow>
            ) : (
              teamUsers.map((u) => (
                <TableRow key={u.id || u.email}>
                  <TableCell className="font-medium text-foreground text-xs">{u.full_name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                  <TableCell>
                    <div className="space-y-1.5">
                      <Badge variant="outline" className="text-[11px]">
                        {u.role}
                      </Badge>
                      {u.is_active && u.role !== 'SUPER_ADMIN' && (
                        <div>
                          <Button type="button" variant="outline" size="xs" disabled={invites[u.email]?.pending}
                            aria-label={`Send email invitation to ${u.email}`} onClick={() => inviteStaff(u.email)}>
                            {invites[u.email]?.pending ? 'Sending…' : 'Send email invitation'}
                          </Button>
                          {invites[u.email]?.message && (
                            <p className="mt-1 max-w-xs whitespace-normal text-xs"
                              role={invites[u.email].failed ? 'alert' : 'status'}>{invites[u.email].message}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`text-[11px] ${
                        u.is_active !== false
                          ? 'border-verified-border bg-verified-soft text-verified-foreground'
                          : 'border-border bg-secondary text-muted-foreground'
                      }`}
                    >
                      {u.is_active !== false ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={async () => {
                        try {
                          await updateAdminUserApi({ id: u.id, is_active: u.is_active === false });
                          await loadTeamUsers();
                        } catch (err) {
                          setTeamError(err instanceof Error ? err.message : 'Failed to update status');
                        }
                      }}
                    >
                      {u.is_active !== false ? 'Deactivate' : 'Activate'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
