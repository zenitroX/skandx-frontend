import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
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
import { safeHttpUrl } from '../../data/propertiesData';
import {
  formatCoverage, formatScrapeRunRecords, runCoverage, sourceProgress, summarizeScrapeRun,
} from '@/lib/scrapeRunSummary';

const ZENSCRAPE_URL = safeHttpUrl(
  import.meta.env?.VITE_ZENSCRAPE_URL || 'https://zenscrape.duckdns.org/#/'
);

export default function CrawlerTab({
  isScrapingRunning,
  handleTriggerScrapeClick,
  templateCatalog,
  templateError,
  manualTemplate,
  setManualTemplate,
  loadScrapeTemplates,
  scrapeSchedule,
  setScrapeSchedule,
  handleSaveSchedule,
  isSavingSchedule,
  liveBackendLogs,
  scrapeLogs,
  scrapeRuns,
  logEndRef,
  loadScrapeRuns,
  loadingRuns,
  statusBadgeStyles,
}) {
  const directScraper = templateCatalog?.enabled === true;
  const scraperTemplates = templateCatalog?.templates || [];
  const activeRun =
    scrapeRuns[0] &&
    (scrapeRuns[0].status === 'running' || scrapeRuns[0].status === 'queued')
      ? scrapeRuns[0]
      : null;
  const consoleLines = liveBackendLogs.length > 0 ? liveBackendLogs : scrapeLogs;
  const progress = sourceProgress(scrapeRuns);

  return (
    <div className="space-y-5">
      <Card className="rounded-xl py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-dusty-border bg-brand-dusty-soft text-brand-dusty">
              <span className="material-icons-outlined size-4" aria-hidden="true">public</span>
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-medium text-foreground">
                Zenscrape Visual Collector
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                Build bank-notice templates and inspect source runs in Zenscrape.
              </p>
            </div>
          </div>
          {ZENSCRAPE_URL && (
            <Button asChild variant="outline" size="sm">
              <a href={ZENSCRAPE_URL} target="_blank" rel="noopener noreferrer">
                Open Zenscrape
                <span className="material-icons-outlined size-3.5" aria-hidden="true">open_in_new</span>
              </a>
            </Button>
          )}
        </div>
      </Card>

      <Card className="rounded-xl py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-navy-border bg-brand-navy-soft text-brand-navy">
              <span className="material-icons-outlined size-4" aria-hidden="true">terminal</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-xl font-medium text-foreground">
                  Crawler &amp; OCR Pipeline
                </h2>
                {activeRun && (
                  <Badge variant="info" className="text-[11px]">
                    <span className="fintech-badge-dot animate-pulse" />
                    {activeRun.status}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-text-secondary">
                Run the scraper and inspect live execution output below.
              </p>
            </div>
          </div>
          <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
            {directScraper && (
              <Select value={manualTemplate} onValueChange={setManualTemplate}>
                <SelectTrigger aria-label="Template to run" className="h-9 w-full sm:w-56 bg-card">
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  {scraperTemplates.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button type="button" variant="outline" size="sm" onClick={loadScrapeTemplates}>
              <span className="material-icons-outlined size-3.5" aria-hidden="true">refresh</span>
              Refresh templates
            </Button>
            <Button
              size="sm"
              onClick={handleTriggerScrapeClick}
              disabled={!templateCatalog || isScrapingRunning || (directScraper && !manualTemplate)}
            >
              <span className="material-icons-outlined size-3.5" aria-hidden="true">play_arrow</span>
              {isScrapingRunning ? 'Queueing...' : 'Run Scraper'}
            </Button>
          </div>
        </div>

        {templateError && (
          <div
            role="alert"
            className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive-soft-foreground"
          >
            <span className="material-icons-outlined size-4 shrink-0" aria-hidden="true">error_outline</span>
            <span>{templateError}</span>
          </div>
        )}

        {directScraper && !scraperTemplates.length && (
          <div className="mx-5 mt-4 flex items-center gap-2 rounded-lg border border-pending-border bg-pending-soft px-3.5 py-2.5 text-xs font-medium text-pending-foreground">
            <span className="material-icons-outlined size-4 shrink-0" aria-hidden="true">warning_amber</span>
            <span>
              No templates are available. Create one in Zenscrape with its own schedule disabled.
            </span>
          </div>
        )}

        <div className="fintech-toolbar flex flex-wrap items-end gap-4 px-5 py-3.5">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">Auto-Scrape</Label>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScrapeSchedule((s) => ({ ...s, enabled: !s.enabled }))}
                className={
                  scrapeSchedule.enabled
                    ? 'border-verified-border bg-verified-soft text-verified-foreground hover:bg-verified-soft-hover'
                    : 'text-muted-foreground'
                }
              >
                <span className="fintech-badge-dot" />
                {scrapeSchedule.enabled ? 'Enabled' : 'Paused'}
              </Button>
            </div>
          </div>

          <div className="min-w-44 flex-1 sm:flex-initial space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">Frequency</Label>
            <Select
              value={String(scrapeSchedule.interval_hours)}
              onValueChange={(val) =>
                setScrapeSchedule((s) => ({ ...s, interval_hours: Number(val) }))
              }
            >
              <SelectTrigger className="h-9 w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Every 1 hour</SelectItem>
                <SelectItem value="4">Every 4 hours</SelectItem>
                <SelectItem value="6">Every 6 hours</SelectItem>
                <SelectItem value="8">Every 8 hours (3x/day)</SelectItem>
                <SelectItem value="12">Every 12 hours (2x/day)</SelectItem>
                <SelectItem value="24">Every 24 hours (Daily)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {directScraper ? (
            <div className="min-w-44 flex-1 sm:flex-initial space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">
                Scheduled template
              </Label>
              <Select
                value={scrapeSchedule.template_id ? String(scrapeSchedule.template_id) : ''}
                onValueChange={(value) =>
                  setScrapeSchedule((schedule) => ({ ...schedule, template_id: Number(value) }))
                }
              >
                <SelectTrigger aria-label="Scheduled template" className="h-9 w-full bg-card">
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  {scraperTemplates.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="min-w-44 flex-1 sm:flex-initial space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Portal Scope</Label>
              <Select
                value={scrapeSchedule.portal}
                onValueChange={(val) => setScrapeSchedule((s) => ({ ...s, portal: val }))}
              >
                <SelectTrigger className="h-9 w-full bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Portals</SelectItem>
                  <SelectItem value="baanknet">Baanknet / IBAPI</SelectItem>
                  <SelectItem value="banks">All Bank Tables</SelectItem>
                  <SelectItem value="canara">Canara Bank</SelectItem>
                  <SelectItem value="iob">Indian Overseas Bank (IOB)</SelectItem>
                  <SelectItem value="sbi">State Bank of India (SBI)</SelectItem>
                  <SelectItem value="c1">C1 India (BankeAuctions)</SelectItem>
                  <SelectItem value="eauctionsindia">eAuctionsIndia</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            type="button"
            variant="dusty"
            size="sm"
            className="h-9"
            onClick={handleSaveSchedule}
            disabled={
              !templateCatalog ||
              isSavingSchedule ||
              (directScraper &&
                scrapeSchedule.enabled &&
                !scraperTemplates.some((item) => item.id === scrapeSchedule.template_id))
            }
          >
            {isSavingSchedule ? 'Saving...' : 'Save Schedule'}
          </Button>
        </div>

        <CardContent className="p-5">
          <div className="overflow-hidden rounded-lg border border-border bg-card-subtle">
            <div className="flex items-center justify-between border-b border-border bg-secondary/50 px-3.5 py-2 text-[11px] font-medium text-muted-foreground">
              <span>Pipeline Output</span>
              <span className="tabular-nums">{consoleLines.length} lines</span>
            </div>
            <div className="h-64 overflow-y-auto p-4 font-mono text-xs text-foreground space-y-1.5">
              {consoleLines.map((line, i) => (
                <div key={i} className="leading-relaxed whitespace-pre-wrap break-words">
                  {line}
                </div>
              ))}
              {liveBackendLogs.length === 0 && activeRun && (
                <div className="font-medium text-verified-foreground">
                  [Live Run {String(activeRun.id).slice(0, 8)}] status={activeRun.status} |{' '}
                  {formatScrapeRunRecords(summarizeScrapeRun(activeRun))}
                </div>
              )}
              <div ref={logEndRef} />
            </div>
          </div>
        </CardContent>
      </Card>

      {progress.length > 0 && <SourceProgress items={progress} />}

      <Card className="rounded-xl py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2">
            <h3 className="font-serif text-lg font-medium text-foreground">Recent Scrape Runs</h3>
            <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              scrape_runs
            </span>
          </div>
          <Button variant="outline" size="xs" onClick={loadScrapeRuns} disabled={loadingRuns}>
            <span
              className={`material-icons-outlined size-3 ${loadingRuns ? 'animate-spin' : ''}`}
              aria-hidden="true"
            >
              refresh
            </span>
            Refresh
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Run ID</TableHead>
              <TableHead>Portal / Source</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Records</TableHead>
              <TableHead>Started</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {scrapeRuns.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-10 text-center text-xs text-muted-foreground">
                  {loadingRuns ? 'Loading scrape_runs...' : 'No recent scrape_runs recorded yet.'}
                </TableCell>
              </TableRow>
            ) : (
              scrapeRuns.map((run) => (
                <TableRow key={run.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {String(run.id).slice(0, 8)}
                  </TableCell>
                  <TableCell className="text-xs font-medium text-foreground">
                    {run.portal || run.source_portal || run.source || 'All Portals'}
                    {run.trigger_source ? (
                      <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                        ({run.trigger_source})
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <Badge
                        variant="outline"
                        className={`text-[11px] ${
                          statusBadgeStyles[String(run.status || '').toLowerCase()] || ''
                        }`}
                      >
                        {run.status || 'UNKNOWN'}
                      </Badge>
                      {run.error_summary ? (
                        <p
                          className="max-w-xs truncate text-[11px] text-destructive-soft-foreground"
                          title={run.error_summary}
                        >
                          {run.error_summary}
                        </p>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">
                    <RunRecords run={run} />
                  </TableCell>
                  <TableCell className="tabular-nums text-xs text-muted-foreground whitespace-nowrap">
                    {run.started_at || run.created_at
                      ? new Date(run.started_at || run.created_at).toLocaleString('en-IN')
                      : '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

/** How far batched sources have got through all their pages, from each source's latest finished run. */
function SourceProgress({ items }) {
  return (
    <Card className="rounded-xl py-0 gap-0 overflow-hidden">
      <div className="border-b border-border px-5 py-3.5">
        <h3 className="font-serif text-lg font-medium text-foreground">Source Coverage</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Some sources are read a few pages per run. Each run continues where the last one stopped.
        </p>
      </div>
      <ul className="divide-y divide-border">
        {items.map((item) => {
          const percent = Math.round((item.pagesRead / item.totalPages) * 100);
          return (
            <li key={item.portal} className="space-y-2 px-5 py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-foreground">{item.portal}</p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {item.pagesRead} of {item.totalPages} pages read this round ({percent}%)
                </p>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-label={`${item.portal} coverage`}
                aria-valuemin={0}
                aria-valuemax={item.totalPages}
                aria-valuenow={item.pagesRead}
              >
                <div
                  className={`h-full rounded-full ${item.complete ? 'bg-verified' : 'bg-brand-dusty'}`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {item.complete ? (
                  <>All {item.totalListings ?? ''} listings on this source have been checked. The next run starts a new round from page 1.</>
                ) : (
                  <>
                    <span className="font-semibold text-foreground">
                      About {item.remainingListings} of {item.totalListings} listings
                    </span>{' '}
                    are still to be fetched ({item.totalPages - item.pagesRead} pages). Run this template again to
                    continue from page {item.nextPage}.
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Records cell: "12 found · 3 new · 9 already imported", with the new count highlighted. */
function RunRecords({ run }) {
  const summary = summarizeScrapeRun(run);
  const coverage = runCoverage(run);
  const coverageLine = coverage && (
    <span className="mt-0.5 block whitespace-nowrap text-[11px] text-muted-foreground">{formatCoverage(coverage)}</span>
  );
  if (!summary.staging) {
    return (
      <>
        <span className="font-semibold text-foreground">{formatScrapeRunRecords(summary)}</span>
        {coverageLine}
      </>
    );
  }
  return (
    <>
    <span title={formatScrapeRunRecords(summary)} className="whitespace-nowrap">
      <span className="text-foreground">{summary.found} found</span>
      {' · '}
      <span className={summary.staged ? 'font-semibold text-verified-foreground' : 'font-semibold text-foreground'}>
        {summary.staged} new
      </span>
      {summary.duplicates > 0 && <>{' · '}{summary.duplicates} already imported</>}
      {summary.incomplete > 0 && <>{' · '}{summary.incomplete} incomplete</>}
    </span>
    {coverageLine}
    </>
  );
}
