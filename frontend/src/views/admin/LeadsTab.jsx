import React from 'react';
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
    <Card className="rounded-lg py-0 gap-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="font-serif text-xl font-medium text-foreground">Buyer Leads</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track buyer inquiries and update advisory follow-up status.
          </p>
        </div>

        <Select value={leadStatusFilter} onValueChange={setLeadStatusFilter}>
          <SelectTrigger className="w-48 bg-card">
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
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredLeads.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                No buyer leads match the selected status filter.
              </TableCell>
            </TableRow>
          ) : (
            filteredLeads.map((lead, idx) => {
              const status = lead.status || 'REQUEST_RECEIVED';
              return (
                <TableRow key={lead.id}>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">
                    {idx + 1}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-foreground">{lead.customerName}</p>
                    <p className="tabular-nums text-xs text-muted-foreground">
                      {lead.phone} {lead.email ? `· ${lead.email}` : ''}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                    {lead.propertyTitle}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {lead.inquiryType || 'Site Inspection'}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={status}
                      onValueChange={(val) => onUpdateLeadStatus?.(lead.id, val)}
                    >
                      <SelectTrigger
                        className={`h-8 w-40 text-xs font-medium ${
                          leadStatusStyle[status] || leadStatusStyle.REQUEST_RECEIVED
                        }`}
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
