import React from 'react';
import {
  Scale,
  BarChart3,
  Compass,
  IndianRupee,
  FileCheck,
  Gavel,
  ArrowRight,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const SERVICES = [
  {
    icon: Scale,
    title: 'Empanelled Legal Scrutiny',
    desc: '30-year title verification, encumbrance certificates (EC), SARFAESI compliance checks, and pending litigation review.',
  },
  {
    icon: BarChart3,
    title: 'Independent Valuation Reports',
    desc: 'Third-party architectural and market valuation benchmarks to assess true replacement cost and yield.',
  },
  {
    icon: Compass,
    title: 'Accompanied Site Visits',
    desc: 'Scheduled on-site inspections coordinated with our ground officers and authorizing bank branches prior to auction day.',
  },
  {
    icon: IndianRupee,
    title: 'Auction Financing & EMD',
    desc: 'Guidance on Earnest Money Deposit timelines and NBFC/bank financing options for successful bidders.',
  },
  {
    icon: FileCheck,
    title: 'Post-Auction Documentation',
    desc: 'Sale Certificate issuance, Sub-Registrar registration, Patta/Khata mutation, and utility transfer support.',
  },
  {
    icon: Gavel,
    title: 'Official Portal Bidding Guidance',
    desc: 'Step-by-step readiness for e-Bikray, IBAPI, MSTC, and C1 India e-auction bidding windows.',
  },
];

export default function ServicesView({ onOpenAuth, onNavigate }) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
      <div className="max-w-2xl border-b border-border pb-6 mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Buyer Facilitation &amp; Diligence
        </p>
        <h1 className="font-serif text-3xl font-medium text-foreground mt-1">
          Institutional Advisory Services
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          Structured legal verification, site inspection, and post-auction documentation support.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {SERVICES.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.title} className="shadow-none rounded-lg">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <div className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                    <Icon className="size-4" />
                  </div>
                  <CardTitle className="text-base font-semibold">{s.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-muted-foreground">
                {s.desc}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-lg border border-border bg-card p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-xl font-medium text-foreground">
            Ready to review verified bank properties?
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Create a buyer account to save listings and request advisor coordination.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => onNavigate?.('auctions')}>
            Browse Listings
          </Button>
          <Button onClick={() => onOpenAuth?.('register')}>
            Create Account
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
