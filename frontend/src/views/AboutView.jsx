import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ABOUT_CONTENT } from '../content/about';

export default function AboutView({ onNavigate }) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 space-y-10">
      <div className="max-w-3xl border-b border-border pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {ABOUT_CONTENT.eyebrow}
        </p>
        <h1 className="font-serif text-3xl font-medium text-foreground mt-1">
          {ABOUT_CONTENT.heading}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground mt-3">
          {ABOUT_CONTENT.subtitle}
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {ABOUT_CONTENT.principles.map((p) => (
          <Card key={p.title} variant="pastelBlue" className="rounded-lg">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold text-card-pastel-blue-foreground">
                {p.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-card-pastel-blue-muted">
              {p.desc}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={() => onNavigate?.('auctions')}>
          {ABOUT_CONTENT.ctaLabel}
          <span className="material-icons-outlined size-4" aria-hidden="true">arrow_forward</span>
        </Button>
      </div>
    </div>
  );
}
