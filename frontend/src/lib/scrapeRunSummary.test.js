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
