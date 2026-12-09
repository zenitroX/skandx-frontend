import React, { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatPriceShort, formatSqft, typeLabel, formatLocation, formatPossessionLabel } from '../data/propertiesData';

export default function CompareView({ properties, onNavigate, onViewProperty, onContact, onEnsureProperties }) {
  const [searchParams] = useSearchParams();
  const idsParam = searchParams.get('ids') || '';
  const selectedIds = idsParam.split(',').map((s) => s.trim()).filter(Boolean);

  useEffect(() => {
    if (onEnsureProperties && idsParam) onEnsureProperties(idsParam.split(',').map((s) => s.trim()).filter(Boolean));
  }, [idsParam, onEnsureProperties]);
  const compared =
    selectedIds.length > 0
      ? properties.filter((p) => selectedIds.includes(String(p.id)))
      : properties.slice(0, 3);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-serif text-3xl font-medium text-foreground">
            Compare Auction Properties
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Side-by-side factual comparison. Pending checks and risks are shown transparently.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigate('auctions')}>
          <span className="material-icons-outlined size-4" aria-hidden="true">arrow_back</span>
          Back to Listings
        </Button>
      </div>

      {compared.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <p className="text-sm text-muted-foreground">No properties selected for comparison.</p>
          <Button size="sm" onClick={() => onNavigate('auctions')}>
            Browse Verified Listings
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-lg">
          <div className="overflow-x-auto">
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow className="bg-secondary/60">
                  <TableHead className="w-44 font-semibold text-foreground">Attribute</TableHead>
                  {compared.map((p) => (
                    <TableHead key={p.id}>
                      <button
                        type="button"
                        onClick={() => onViewProperty(p.id)}
                        className="font-serif text-sm font-semibold text-foreground hover:underline underline-offset-4 text-left"
                      >
                        {p.title}
                      </button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {[
                  ['Reserve Price', (p) => {
                    const reserve = Number(p.reserve);
                    return p.reserve && Number.isFinite(reserve)
                      ? `₹${reserve.toLocaleString('en-IN')} (${formatPriceShort(reserve)})`
                      : 'Not available';
                  }],
                  ['EMD Amount', (p) => {
                    const emd = Number(p.emd);
                    return p.emd && Number.isFinite(emd)
                      ? `₹${emd.toLocaleString('en-IN')}`
                      : 'Not available';
                  }],
                  ['Property Type', (p) => typeLabel(p.type)],
                  ['Location', (p) => formatLocation(p.locality) || 'Not available'],
                  ['Area', (p) => (p.area ? formatSqft(p.area) : 'Not available')],
                  ['Auction Date', (p) => {
                    if (!p.auctionEnd) return 'To be confirmed';
                    const d = new Date(p.auctionEnd);
                    return Number.isNaN(d.getTime()) ? 'To be confirmed' : d.toLocaleDateString('en-IN');
                  }],
                  ['Possession', (p) => formatPossessionLabel(p.possessionType, 'As per notice')],
                  ['Bank', (p) => p.bank || 'Not available'],
                  ['Verification', (p) => {
                    const dims = p.verificationDimensions || {};
                    const completed = Object.values(dims).filter((d) => d?.status === 'COMPLETED').length;
                    return `${completed}/8 checks verified`;
                  }],
                  ['Disclosed Risks', (p) => (
                    p.riskDisclosures?.length
                      ? p.riskDisclosures.map((r) => String(r).replace(/\.+$/, '').trim()).filter(Boolean).join(', ')
                      : 'See property detail'
                  )],
                ].map(([label, getter]) => (
                  <TableRow key={label}>
                    <TableCell className="font-medium text-muted-foreground bg-secondary/25">
                      {label}
                    </TableCell>
                    {compared.map((p) => (
                      <TableCell key={p.id} className="tabular-nums text-sm text-foreground">
                        {getter(p)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell className="font-medium text-muted-foreground bg-secondary/25">
                    Action
                  </TableCell>
                  {compared.map((p) => (
                    <TableCell key={p.id}>
                      <Button size="sm" onClick={() => onContact(p)}>
                        <span className="material-icons-outlined size-3.5" aria-hidden="true">call</span>
                        Contact
                      </Button>
                    </TableCell>
                  ))}
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </div>
  );
}
