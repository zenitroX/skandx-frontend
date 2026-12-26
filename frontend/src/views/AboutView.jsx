import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ABOUT_CONTENT } from '../content/about';
import ServicesBackdrop from '../components/services/ServicesBackdrop';
import { useFillSettingsTokens } from '@/hooks/useSiteSettings';

const YELLOW_PILL_CLASS = 'bg-[#f0c811] text-[#1A263B] hover:bg-[#f0c811] font-semibold';

function SectionHeading({ eyebrow, heading, subtitle, headingId }) {
  return (
    <div className="max-w-2xl">
      <p className="text-xs font-semibold uppercase tracking-wider text-brand-dusty-hover dark:text-brand-dusty">
        {eyebrow}
      </p>
      <h2 id={headingId} className="font-serif text-2xl font-medium text-foreground mt-1 sm:text-3xl">
        {heading}
      </h2>
      {subtitle && (
        <p className="text-sm leading-relaxed text-foreground/80 mt-2">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export default function AboutView({ onNavigate }) {
  const fill = useFillSettingsTokens();
  const { mission, processSection, audiencesSection, governanceSection, ctaSection } = ABOUT_CONTENT;

  return (
    <div className="relative min-h-[calc(100dvh-3rem)] overflow-x-clip bg-background">
      {/* Fixed viewport backdrop pinned below header; only About content scrolls over it */}
      <div
        aria-hidden="true"
        className="pointer-events-none sticky top-12 z-0 h-[calc(100dvh-3rem)] overflow-hidden"
      >
        <ServicesBackdrop variant="energy" />
      </div>

      <div className="relative z-10 -mt-[calc(100dvh-3rem)] mx-auto max-w-[1440px] px-4 py-12 sm:px-6 space-y-14">
        {/* Hero Header */}
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-dusty-hover dark:text-brand-dusty">
          {ABOUT_CONTENT.eyebrow}
        </p>
        <h1 className="font-serif text-3xl font-medium text-foreground mt-1.5 sm:text-4xl">
          {ABOUT_CONTENT.heading}
        </h1>
        <p className="text-sm sm:text-base leading-relaxed text-foreground/80 mt-3">
          {ABOUT_CONTENT.subtitle}
        </p>
      </div>

      {/* Core Principles */}
      <section aria-label="Core Principles">
        <div className="grid gap-5 md:grid-cols-3">
          {ABOUT_CONTENT.principles.map((p) => (
            <Card key={p.title} variant="glass" className="gap-2.5 p-6">
              <CardHeader className="p-0">
                <CardTitle className="text-base font-semibold text-foreground">
                  {p.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 text-sm leading-relaxed text-foreground/80">
                {fill(p.desc)}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Why Skandaxis Exists + Diligence Highlights */}
      <section className="fintech-glass-card p-6 sm:p-8" aria-labelledby="about-mission-heading">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-start">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-dusty-hover dark:text-brand-dusty">
              {mission.eyebrow}
            </p>
            <h2 id="about-mission-heading" className="font-serif text-2xl font-medium text-foreground">
              {mission.heading}
            </h2>
            <div className="space-y-3 pt-1">
              {mission.paragraphs.map((text) => (
                <p key={text} className="text-sm leading-relaxed text-foreground/80">
                  {text}
                </p>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-secondary/55 p-5 sm:p-6 dark:bg-secondary/45">
            <h3 className="text-sm font-semibold text-foreground mb-3.5">
              Institutional Safeguards
            </h3>
            <ul className="space-y-2.5 text-sm text-foreground/90">
              {mission.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5 leading-snug">
                  <span
                    className="material-icons-outlined size-4 text-[#f0c811] shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    check_circle_outline
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 4-Step Verification Architecture */}
      <section className="space-y-6" aria-labelledby="about-process-heading">
        <SectionHeading
          eyebrow={processSection.eyebrow}
          heading={processSection.heading}
          subtitle={processSection.subtitle}
          headingId="about-process-heading"
        />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {processSection.steps.map((item) => (
            <Card key={item.step} variant="glass" className="gap-3 p-6">
              <div className="flex items-center gap-3 min-w-0">
                <div className="inline-flex shrink-0 items-center justify-center text-brand-navy">
                  <span className="material-icons-outlined size-7" aria-hidden="true">
                    {item.icon}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider tabular-nums text-brand-dusty-hover dark:text-brand-dusty">
                    Step {item.step}
                  </p>
                  <CardTitle className="text-base font-semibold tracking-tight text-foreground mt-0.5 leading-snug">
                    {item.title}
                  </CardTitle>
                </div>
              </div>
              <CardContent className="p-0 text-sm leading-relaxed text-foreground/80">
                {fill(item.desc)}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Who We Serve */}
      <section className="space-y-6" aria-labelledby="about-audiences-heading">
        <SectionHeading
          eyebrow={audiencesSection.eyebrow}
          heading={audiencesSection.heading}
          headingId="about-audiences-heading"
        />

        <div className="grid gap-5 md:grid-cols-3">
          {audiencesSection.items.map((item) => (
            <Card key={item.title} variant="glass" className="gap-2.5 p-6">
              <div className="flex items-center gap-2.5">
                <span className="material-icons-outlined size-6 shrink-0 text-brand-navy" aria-hidden="true">
                  {item.icon}
                </span>
                <CardTitle className="text-base font-semibold text-foreground">
                  {item.title}
                </CardTitle>
              </div>
              <CardContent className="p-0 text-sm leading-relaxed text-foreground/80">
                {fill(item.desc)}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Governance & Statutory Scope */}
      <section className="space-y-6" aria-labelledby="about-governance-heading">
        <SectionHeading
          eyebrow={governanceSection.eyebrow}
          heading={governanceSection.heading}
          headingId="about-governance-heading"
        />

        <div className="grid gap-5 md:grid-cols-2">
          {governanceSection.cards.map((card) => (
            <Card key={card.title} variant="glass" className="gap-3 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="material-icons-outlined size-6 shrink-0 text-brand-navy" aria-hidden="true">
                    {card.icon}
                  </span>
                  <CardTitle className="text-base font-semibold text-foreground">
                    {card.title}
                  </CardTitle>
                </div>
                <Badge className={`shrink-0 ${YELLOW_PILL_CLASS}`}>
                  {card.badge}
                </Badge>
              </div>
              <CardContent className="p-0 text-sm leading-relaxed text-foreground/80">
                {fill(card.desc)}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <div className="fintech-glass-card flex flex-col items-start justify-between gap-4 p-6 sm:p-7 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-xl font-medium text-foreground">
            {ctaSection.heading}
          </h2>
          <p className="text-sm text-foreground/80 mt-1">
            {ctaSection.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Button variant="outline" onClick={() => onNavigate?.('services')}>
            {ctaSection.secondaryCta}
          </Button>
          <Button
            onClick={() => onNavigate?.('auctions')}
            className="bg-[#f0c811] text-[#1A263B] hover:bg-[#dfb90d] active:bg-[#d1ad09]"
          >
            {ABOUT_CONTENT.ctaLabel}
            <span className="material-icons-outlined size-4" aria-hidden="true">arrow_forward</span>
          </Button>
        </div>
      </div>
      </div>
    </div>
  );
}
