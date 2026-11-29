import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const PRINCIPLES = [
  {
    title: 'Verification before publication',
    desc: 'Raw bank notices are never shown unreviewed. Our back-office desk validates reserve prices, survey numbers, and possession status first.',
  },
  {
    title: 'Transparent risk disclosure',
    desc: 'Symbolic vs. physical possession, pending municipal dues, and title conditions are surfaced plainly alongside every asset.',
  },
  {
    title: 'Statutory portal clarity',
    desc: 'Bidding occurs exclusively on bank-empanelled portals (e-Bikray, IBAPI, MSTC, C1 India). SKANDX provides diligence and facilitation.',
  },
];

export default function AboutView({ onNavigate }) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 space-y-10">
      <div className="max-w-3xl border-b border-border pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          About SKANDX
        </p>
        <h1 className="font-serif text-3xl font-medium text-foreground mt-1">
          Bringing institutional clarity to Indian bank-auction real estate.
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground mt-3">
          SKANDX is built for buyers, family offices, and institutional investors evaluating
          distressed assets under the SARFAESI Act, 2002 and Debt Recovery Tribunal (DRT) mandates.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {PRINCIPLES.map((p) => (
          <Card key={p.title} className="shadow-none rounded-lg">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">{p.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              {p.desc}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={() => onNavigate?.('auctions')}>
          Browse verified listings
          <ArrowRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
