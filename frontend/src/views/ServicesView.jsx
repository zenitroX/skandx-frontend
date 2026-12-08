import React from 'react';
import { Button } from '@/components/ui/button';
import { SERVICES_CONTENT } from '../content/services';
import ServicesBackdrop from '../components/services/ServicesBackdrop';

const ICON_MAP = {
  scale: 'balance',
  chart: 'bar_chart',
  compass: 'explore',
  rupee: 'currency_rupee',
  fileCheck: 'task',
  gavel: 'gavel',
};

export default function ServicesView({ onOpenAuth, onNavigate }) {
  return (
    <div className="relative min-h-[calc(100dvh-3rem)] overflow-x-clip bg-background">
      {/* Fixed viewport backdrop pinned below header; only service content scrolls over it */}
      <div
        aria-hidden="true"
        className="pointer-events-none sticky top-12 z-0 h-[calc(100dvh-3rem)] overflow-hidden"
      >
        <ServicesBackdrop />
      </div>

      <div className="relative z-10 -mt-[calc(100dvh-3rem)] mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
        <div className="max-w-3xl border-b border-border pb-6 mb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-dusty-hover dark:text-brand-dusty">
            {SERVICES_CONTENT.eyebrow}
          </p>
          <h1 className="font-serif text-3xl font-medium text-foreground mt-1.5 sm:text-4xl">
            {SERVICES_CONTENT.heading}
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-foreground/80 mt-2.5">
            {SERVICES_CONTENT.subtitle}
          </p>
        </div>

        <div className="space-y-10 md:space-y-12">
          {SERVICES_CONTENT.items.map((s, idx) => {
            const iconName = ICON_MAP[s.iconKey] || 'balance';
            const stepNo = String(idx + 1).padStart(2, '0');
            const isRight = idx % 2 === 1;
            return (
              <div
                key={s.title}
                className={`flex ${isRight ? 'md:justify-end' : 'md:justify-start'}`}
              >
                <article className="w-full md:w-[68%] lg:w-[54%] flex flex-col rounded-2xl border-0 bg-white/55 p-6 sm:p-7 backdrop-blur-xl backdrop-saturate-150 shadow-[0_8px_32px_rgba(26,50,99,0.06)] transition-[background-color,box-shadow] duration-200 hover:bg-white/65 hover:shadow-[0_12px_36px_rgba(26,50,99,0.10)] dark:bg-slate-900/55 dark:shadow-[0_8px_32px_rgba(0,0,0,0.32)] dark:hover:bg-slate-900/65">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border-0 bg-brand-navy-soft/85 text-brand-navy">
                        <span className="material-icons-outlined size-4" aria-hidden="true">
                          {iconName}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-dusty-hover dark:text-brand-dusty">
                          {stepNo} · {s.tag}
                        </p>
                        <h2 className="text-lg font-semibold tracking-tight text-foreground mt-0.5">
                          {s.title}
                        </h2>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-foreground">
                    {s.desc}
                  </p>

                  {Array.isArray(s.details) && s.details.length > 0 && (
                    <ul className="mt-4 space-y-2 text-sm text-foreground/90">
                      {s.details.map((detail) => (
                        <li key={detail} className="flex items-start gap-2 leading-snug">
                          <span
                            className="material-icons-outlined size-3.5 text-brand-navy shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            check_circle_outline
                          </span>
                          <span>{detail}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {(s.deliverable || s.timeline) && (
                    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium text-foreground/85">
                      {s.deliverable && (
                        <span className="inline-flex items-center gap-1.5 text-foreground/90">
                          <span className="material-icons-outlined size-3 text-brand-dusty-hover dark:text-brand-dusty" aria-hidden="true">
                            description
                          </span>
                          Deliverable: {s.deliverable}
                        </span>
                      )}
                      {s.timeline && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="material-icons-outlined size-3 text-brand-dusty-hover dark:text-brand-dusty" aria-hidden="true">
                            schedule
                          </span>
                          {s.timeline}
                        </span>
                      )}
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 rounded-2xl border-0 bg-white/55 p-6 sm:p-7 backdrop-blur-xl backdrop-saturate-150 shadow-[0_8px_32px_rgba(26,50,99,0.06)] dark:bg-slate-900/55 dark:shadow-[0_8px_32px_rgba(0,0,0,0.32)] sm:flex-row sm:items-center">
          <div>
            <h2 className="font-serif text-xl font-medium text-foreground">
              {SERVICES_CONTENT.ctaBanner.heading}
            </h2>
            <p className="text-sm text-foreground/80 mt-1">
              {SERVICES_CONTENT.ctaBanner.subtitle}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Button variant="outline" onClick={() => onNavigate?.('auctions')}>
              {SERVICES_CONTENT.ctaBanner.browseCta}
            </Button>
            <Button onClick={() => onOpenAuth?.('register')}>
              {SERVICES_CONTENT.ctaBanner.createAccountCta}
              <span className="material-icons-outlined size-4" aria-hidden="true">arrow_forward</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
