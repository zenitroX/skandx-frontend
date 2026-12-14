import test from 'node:test';
import assert from 'node:assert/strict';
import { formatScrapeRunRecords, summarizeScrapeRun } from './scrapeRunSummary.js';

test('reads staged counts from source_results, not listings_scraped', () => {
  const run = {
    listings_scraped: 0,
    listings_skipped: 9,
    source_results: {
      'SKANDX Bankeauctions Tamil Nadu': {
        status: 'completed', found: 12, staged: 3, duplicates: 9, incomplete: 0, scraped: 0, skipped: 9,
      },
    },
  };
  const summary = summarizeScrapeRun(run);
  assert.deepEqual(summary, { staging: true, found: 12, staged: 3, duplicates: 9, incomplete: 0 });
  assert.equal(formatScrapeRunRecords(summary), '12 found · 3 new · 9 already imported');
});

test('a run that found nothing says so', () => {
  const summary = summarizeScrapeRun({ source_results: { TN: { found: 0, staged: 0, duplicates: 0, incomplete: 0 } } });
  assert.equal(formatScrapeRunRecords(summary), '0 found · 0 new');
});

test('adds up several sources and shows incomplete rows', () => {
  const summary = summarizeScrapeRun({
    source_results: JSON.stringify({
      a: { found: 5, staged: 2, duplicates: 2, incomplete: 1 },
      b: { found: 4, staged: 4, duplicates: 0, incomplete: 0 },
    }),
  });
  assert.equal(formatScrapeRunRecords(summary), '9 found · 6 new · 2 already imported · 1 incomplete');
});

test('older direct-import runs fall back to listings_scraped', () => {
  assert.equal(formatScrapeRunRecords(summarizeScrapeRun({ listings_scraped: 10 })), '10 scraped');
  assert.equal(
    formatScrapeRunRecords(summarizeScrapeRun({ listings_scraped: 4, listings_skipped: 2, source_results: { x: { status: 'completed', scraped: 4 } } })),
    '4 scraped · 2 skipped',
  );
});

test('a still-starting run or bad data shows zero instead of breaking', () => {
  assert.equal(formatScrapeRunRecords(summarizeScrapeRun({ source_results: { x: { status: 'starting' } } })), '0 scraped');
  assert.equal(formatScrapeRunRecords(summarizeScrapeRun({ source_results: 'not json' })), '0 scraped');
  assert.equal(formatScrapeRunRecords(summarizeScrapeRun(null)), '0 scraped');
});

const batch = (portal, coverage, status = 'completed') => ({
  portal, status, source_results: { [portal]: { status: 'completed', found: 60, staged: 40, coverage } },
});

test('reads and formats where a batch sat in the source', async () => {
  const { runCoverage, formatCoverage } = await import('./scrapeRunSummary.js');
  const run = batch('tn', { start_page: 2, end_page: 7, next_page: 8, total_pages: 18, total_listings: 173 });
  assert.deepEqual(runCoverage(run), { start: 2, end: 7, next: 8, totalPages: 18, totalListings: 173 });
  assert.equal(formatCoverage(runCoverage(run)), 'Pages 2–7 of 18 · next run starts at page 8');
  const last = batch('tn', { start_page: 14, end_page: 18, next_page: 1, total_pages: 18, total_listings: 173 });
  assert.equal(formatCoverage(runCoverage(last)), 'Pages 14–18 of 18 · reached the end, next run starts again at page 1');
  const older = batch('tn', { start_page: 1, end_page: 1, next_page: 2 });
  assert.equal(formatCoverage(runCoverage(older)), 'Page 1 · next run starts at page 2');
  assert.equal(runCoverage({ source_results: { tn: { found: 3 } } }), null);
  assert.equal(runCoverage(batch('tn', { start_page: '2', end_page: 7, next_page: 8 })), null);
  assert.equal(formatCoverage(null), '');
});

test('shows progress through the whole source from the latest finished run', async () => {
  const { sourceProgress } = await import('./scrapeRunSummary.js');
  const runs = [
    batch('tn', { start_page: 8, end_page: 13, next_page: 14, total_pages: 18, total_listings: 173 }, 'running'),
    batch('tn', { start_page: 2, end_page: 7, next_page: 8, total_pages: 18, total_listings: 173 }),
    batch('tn', { start_page: 1, end_page: 1, next_page: 2, total_pages: 18, total_listings: 173 }),
    batch('kerala', { start_page: 5, end_page: 6, next_page: 1, total_pages: 6, total_listings: 55 }),
    { portal: 'sbi', status: 'completed', source_results: { sbi: { found: 4, staged: 1 } } },
  ];
  assert.deepEqual(sourceProgress(runs), [
    { portal: 'tn', pagesRead: 7, totalPages: 18, totalListings: 173, remainingListings: 103, nextPage: 8, complete: false },
    { portal: 'kerala', pagesRead: 6, totalPages: 6, totalListings: 55, remainingListings: 0, nextPage: 1, complete: true },
  ]);
  assert.deepEqual(sourceProgress(null), []);
});
