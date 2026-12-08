import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

const LEAD_STATUS_DARK_FALLBACK = {
  REQUEST_RECEIVED: 'dark:bg-info-soft dark:hover:bg-info-soft',
  CONTACTED: 'dark:bg-indigo-soft dark:hover:bg-indigo-soft',
  IN_PROGRESS: 'dark:bg-pending-soft dark:hover:bg-pending-soft',
  CLOSED: 'dark:bg-neutral-soft dark:hover:bg-neutral-soft',
};

export default function LeadsTab({
  leads,
  filteredLeads,
  leadStatusFilter,
  setLeadStatusFilter,
  leadStatuses,
  leadStatusStyle,
  onUpdateLeadStatus,
}) {
  return (
    <Card className="rounded-xl py-0 gap-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-navy-border bg-brand-navy-soft text-brand-navy">
            <span className="material-icons-outlined size-4" aria-hidden="true">group</span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-medium text-foreground">Buyer Leads</h2>
              <Badge variant="info" className="tabular-nums text-[11px]">
                {filteredLeads.length}
                {leadStatusFilter !== 'ALL' ? ` of ${leads.length}` : ''}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-text-secondary">
              Track buyer inquiries and update advisory follow-up status.
            </p>
          </div>
        </div>

        <Select value={leadStatusFilter} onValueChange={setLeadStatusFilter}>
          <SelectTrigger
            aria-label="Filter buyer leads by status"
            className="h-9 w-full sm:w-52 bg-card"
          >
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Statuses ({leads.length})</SelectItem>
            {leadStatuses.map((st) => (
              <SelectItem key={st} value={st}>
                {st}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-12">#</TableHead>
            <TableHead>Buyer</TableHead>
            <TableHead>Property</TableHead>
            <TableHead>Service</TableHead>
            <TableHead className="w-48">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredLeads.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-12 text-center">
                <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                  <div className="flex size-10 items-center justify-center rounded-full border border-brand-beige-border bg-brand-beige text-brand-beige-foreground">
                    <span className="material-icons-outlined size-4" aria-hidden="true">group</span>
                  </div>
                  <p className="text-sm font-medium text-foreground">
                    No buyer leads match the selected status filter.
                  </p>
                  {leadStatusFilter !== 'ALL' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setLeadStatusFilter('ALL')}
                    >
                      Show all statuses
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ) : (
            filteredLeads.map((lead, idx) => {
              const status = lead.status || 'REQUEST_RECEIVED';
              const statusClass =
                leadStatusStyle[status] || leadStatusStyle.REQUEST_RECEIVED || '';
              return (
                <TableRow key={lead.id}>
                  <TableCell className="tabular-nums text-xs font-medium text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="min-w-[180px]">
                    <p className="font-medium text-foreground">{lead.customerName}</p>
                    <p className="mt-0.5 tabular-nums text-xs text-muted-foreground">
                      {lead.phone} {lead.email ? `· ${lead.email}` : ''}
                    </p>
                  </TableCell>
                  <TableCell
                    className="max-w-xs truncate text-xs text-foreground/90"
                    title={lead.propertyTitle}
                  >
                    {lead.propertyTitle}
                  </TableCell>
                  <TableCell>
                    <Badge variant="neutral" className="text-[11px] font-medium">
                      {lead.inquiryType || 'Site Inspection'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={status}
                      onValueChange={(val) => onUpdateLeadStatus?.(lead.id, val)}
                    >
                      <SelectTrigger
                        size="sm"
                        aria-label={`Lead status for ${lead.customerName || 'buyer'}`}
                        className={`h-8 w-48 text-xs font-medium ${
                          LEAD_STATUS_DARK_FALLBACK[status] || ''
                        } ${statusClass}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {leadStatuses.map((st) => (
                          <SelectItem key={st} value={st}>
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </Card>
  );
}
