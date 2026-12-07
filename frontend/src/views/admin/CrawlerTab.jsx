import React from 'react';
import { ExternalLink, Play, RefreshCw } from 'lucide-react';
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

const ZENSCRAPE_URL = safeHttpUrl(
  import.meta.env?.VITE_ZENSCRAPE_URL || 'https://zenscrape.duckdns.org/#/'
);

export default function CrawlerTab({
  isScrapingRunning,
  handleTriggerScrapeClick,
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
  return (
    <div className="space-y-5">
      <Card className="rounded-lg py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-medium text-foreground">
              Zenscrape Visual Collector
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Build visual bank-notice templates and sync drafts directly into the Verification Queue via Supabase.
            </p>
          </div>
          {ZENSCRAPE_URL && (
            <Button asChild variant="outline" size="sm">
              <a href={ZENSCRAPE_URL} target="_blank" rel="noopener noreferrer">
                Open Zenscrape
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          )}
        </div>
      </Card>

      <Card className="rounded-lg py-0 gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="font-serif text-xl font-medium text-foreground">
              Crawler &amp; OCR Pipeline
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Trigger GitHub Actions workflow_dispatch ingestion from Baanknet, IBAPI, and SBI portals.
            </p>
          </div>
          <Button onClick={handleTriggerScrapeClick} disabled={isScrapingRunning}>
            <Play className="size-3.5" />
            {isScrapingRunning ? 'Triggering...' : 'Trigger Scrape'}
          </Button>
        </div>
        <div className="border-b border-border bg-secondary/20 px-5 py-3.5 flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Auto-Scrape</Label>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScrapeSchedule((s) => ({ ...s, enabled: !s.enabled }))}
                className={
                  scrapeSchedule.enabled
                    ? 'border-verified-border bg-verified-soft text-verified-foreground'
                    : ''
                }
              >
                {scrapeSchedule.enabled ? 'Enabled' : 'Paused'}
              </Button>
            </div>
          </div>
          <div className="space-y-1 min-w-44">
            <Label className="text-xs text-muted-foreground">Frequency</Label>
            <Select
              value={String(scrapeSchedule.interval_hours)}
              onValueChange={(val) =>
                setScrapeSchedule((s) => ({ ...s, interval_hours: Number(val) }))
              }
            >
              <SelectTrigger className="h-9 bg-background">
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
          <div className="space-y-1 min-w-40">
            <Label className="text-xs text-muted-foreground">Portal Scope</Label>
            <Select
              value={scrapeSchedule.portal}
              onValueChange={(val) => setScrapeSchedule((s) => ({ ...s, portal: val }))}
            >
              <SelectTrigger className="h-9 bg-background">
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
          <Button type="button" size="sm" onClick={handleSaveSchedule} disabled={isSavingSchedule}>
            {isSavingSchedule ? 'Saving...' : 'Save Schedule'}
          </Button>
        </div>
        <CardContent className="p-4">
          <div className="rounded-md border border-border bg-secondary/40 p-4 font-mono text-xs text-foreground h-64 overflow-y-auto space-y-1.5">
            {(liveBackendLogs.length > 0 ? liveBackendLogs : scrapeLogs).map((line, i) => (
              <div key={i} className="leading-relaxed whitespace-pre-wrap">
                {line}
              </div>
            ))}
            {liveBackendLogs.length === 0 &&
              scrapeRuns[0] &&
              (scrapeRuns[0].status === 'running' || scrapeRuns[0].status === 'queued') && (
                <div className="text-verified">
                  [Live Run {String(scrapeRuns[0].id).slice(0, 8)}] status={scrapeRuns[0].status} |
                  scraped={scrapeRuns[0].listings_scraped ?? 0} | skipped=
                  {scrapeRuns[0].listings_skipped ?? 0}
                </div>
              )}
            <div ref={logEndRef} />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-lg py-0 gap-0 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold text-foreground">
            Recent Scrape Runs (`scrape_runs`)
          </h3>
          <Button variant="outline" size="xs" onClick={loadScrapeRuns} disabled={loadingRuns}>
            <RefreshCw className={`size-3 ${loadingRuns ? 'animate-spin' : ''}`} />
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
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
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
                          className="max-w-xs truncate text-[11px] text-muted-foreground"
                          title={run.error_summary}
                        >
                          {run.error_summary}
                        </p>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{run.listings_scraped ?? 0}</span>
                    {typeof run.listings_skipped === 'number' && run.listings_skipped > 0 && (
                      <span className="ml-1 text-[11px] text-muted-foreground">
                        ({run.listings_skipped} skipped)
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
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
