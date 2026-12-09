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

// Readable label + colour per lead status (stored values stay REQUEST_RECEIVED etc.).
const LEAD_STATUS_META = {
  REQUEST_RECEIVED: {
    label: 'Request received',
    dot: 'bg-sky-500',
    trigger: 'bg-sky-50 text-sky-800 hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/20',
  },
  CONTACTED: {
    label: 'Contacted',
    dot: 'bg-violet-500',
    trigger: 'bg-violet-50 text-violet-800 hover:bg-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/20',
  },
  IN_PROGRESS: {
    label: 'In progress',
    dot: 'bg-amber-500',
    trigger: 'bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/20',
  },
  CLOSED: {
    label: 'Closed',
    dot: 'bg-emerald-500',
    trigger: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/20',
  },
};

function statusLabel(status) {
  return LEAD_STATUS_META[status]?.label || String(status || '').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
}

function StatusOption({ status }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`size-2 shrink-0 rounded-full ${LEAD_STATUS_META[status]?.dot || 'bg-muted-foreground'}`} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}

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
              <SelectItem key={st} value={st} className="text-sm">
                <StatusOption status={st} />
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
                LEAD_STATUS_META[status]?.trigger || leadStatusStyle[status] || '';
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
                    <span className="text-sm text-foreground/90">
                      {lead.inquiryType ? statusLabel(lead.inquiryType) : '—'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={status}
                      onValueChange={(val) => onUpdateLeadStatus?.(lead.id, val)}
                    >
                      <SelectTrigger
                        size="sm"
                        aria-label={`Lead status for ${lead.customerName || 'buyer'}`}
                        className={`h-8 w-48 border-0 text-sm font-medium shadow-none ${statusClass}`}
                      >
                        <SelectValue>
                          <StatusOption status={status} />
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {leadStatuses.map((st) => (
                          <SelectItem key={st} value={st} className="text-sm">
                            <StatusOption status={st} />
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
