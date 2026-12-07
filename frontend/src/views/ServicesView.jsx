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
import { SERVICES_CONTENT } from '../content/services';

const ICON_MAP = {
  scale: Scale,
  chart: BarChart3,
  compass: Compass,
  rupee: IndianRupee,
  fileCheck: FileCheck,
  gavel: Gavel,
};

export default function ServicesView({ onOpenAuth, onNavigate }) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
      <div className="max-w-2xl border-b border-border pb-6 mb-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {SERVICES_CONTENT.eyebrow}
        </p>
        <h1 className="font-serif text-3xl font-medium text-foreground mt-1">
          {SERVICES_CONTENT.heading}
        </h1>
        <p className="text-sm text-muted-foreground mt-2">
          {SERVICES_CONTENT.subtitle}
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {SERVICES_CONTENT.items.map((s) => {
          const Icon = ICON_MAP[s.iconKey] || Scale;
          return (
            <Card key={s.title} variant="pastelBlue" className="rounded-lg">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <div className="fintech-card-pastel-blue-icon inline-flex size-9 shrink-0 items-center justify-center rounded-md">
                    <Icon className="size-4" />
                  </div>
                  <CardTitle className="text-base font-semibold text-card-pastel-blue-foreground">
                    {s.title}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-card-pastel-blue-muted">
                {s.desc}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-lg border border-border bg-card p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-xl font-medium text-foreground">
            {SERVICES_CONTENT.ctaBanner.heading}
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            {SERVICES_CONTENT.ctaBanner.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => onNavigate?.('auctions')}>
            {SERVICES_CONTENT.ctaBanner.browseCta}
          </Button>
          <Button onClick={() => onOpenAuth?.('register')}>
            {SERVICES_CONTENT.ctaBanner.createAccountCta}
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
