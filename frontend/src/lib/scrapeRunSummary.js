// Turn a scrape_runs row into the numbers an admin needs.
//
// Since the worker started staging rows for staff review (7 Dec 2026), it stores the real counts
// per source in `source_results` ({ found, staged, duplicates, incomplete }) and always writes
// listings_scraped = 0. Older runs, which published directly, only have listings_scraped and
// listings_skipped. This reads whichever the run has.

const count = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

function sourceResults(run) {
  let results = run?.source_results;
  if (typeof results === 'string') {
    try {
      results = JSON.parse(results);
    } catch {
      return [];
    }
  }
  if (!results || typeof results !== 'object' || Array.isArray(results)) return [];
  return Object.values(results).filter((r) => r && typeof r === 'object');
}

/** { staging, found, staged, duplicates, incomplete } or { staging: false, scraped, skipped }. */
export function summarizeScrapeRun(run) {
  const staged = sourceResults(run).filter((r) => typeof r.found === 'number' || typeof r.staged === 'number');
  if (staged.length) {
    const sum = (key) => staged.reduce((total, r) => total + count(r[key]), 0);
    return {
      staging: true,
      found: sum('found'),
      staged: sum('staged'),
      duplicates: sum('duplicates'),
      incomplete: sum('incomplete'),
    };
  }
  return { staging: false, scraped: count(run?.listings_scraped), skipped: count(run?.listings_skipped) };
}

/** Short text such as "12 found · 3 new · 9 already imported". */
export function formatScrapeRunRecords(summary) {
  if (!summary.staging) {
    return summary.skipped ? `${summary.scraped} scraped · ${summary.skipped} skipped` : `${summary.scraped} scraped`;
  }
  const parts = [`${summary.found} found`, `${summary.staged} new`];
  if (summary.duplicates) parts.push(`${summary.duplicates} already imported`);
  if (summary.incomplete) parts.push(`${summary.incomplete} incomplete`);
  return parts.join(' · ');
}

// Batched sources (such as Bankeauctions with "resume batches") read a few pages per run and carry
// on from the next page on the following run. The worker saves where each batch sat in the source as
// source_results[portal].coverage = { start_page, end_page, next_page, total_pages?, total_listings? }.

const page = (value) => (Number.isInteger(value) && value > 0 ? value : null);

/** The run's batch position, or null when the source is read in one go. */
export function runCoverage(run) {
  for (const result of sourceResults(run)) {
    const c = result.coverage;
    if (!c || typeof c !== 'object') continue;
    const start = page(c.start_page);
    const end = page(c.end_page);
    const next = page(c.next_page);
    if (!start || !end || !next || end < start) continue;
    const totalPages = page(c.total_pages);
    const totalListings = Number.isInteger(c.total_listings) && c.total_listings >= 0 ? c.total_listings : null;
    return { start, end, next, totalPages, totalListings: totalPages ? totalListings : null };
  }
  return null;
}

/** "Pages 2–7 of 18 · next run starts at page 8". */
export function formatCoverage(coverage) {
  if (!coverage) return '';
  const pages = coverage.start === coverage.end ? `Page ${coverage.start}` : `Pages ${coverage.start}–${coverage.end}`;
  const of = coverage.totalPages ? ` of ${coverage.totalPages}` : '';
  const next = coverage.next === 1
    ? 'reached the end, next run starts again at page 1'
    : `next run starts at page ${coverage.next}`;
  return `${pages}${of} · ${next}`;
}

/**
 * Progress through the whole source for each batched source, from its latest finished run:
 * { portal, pagesRead, totalPages, totalListings, remainingListings, nextPage, complete }.
 */
export function sourceProgress(runs) {
  const seen = new Map();
  for (const run of runs ?? []) {
    if (run?.status !== 'completed' || seen.has(run.portal)) continue;
    const coverage = runCoverage(run);
    if (!coverage?.totalPages) continue;
    const complete = coverage.next === 1;
    const pagesRead = complete ? coverage.totalPages : Math.min(coverage.next - 1, coverage.totalPages);
    const perPage = Math.ceil((coverage.totalListings ?? 0) / coverage.totalPages);
    seen.set(run.portal, {
      portal: run.portal,
      pagesRead,
      totalPages: coverage.totalPages,
      totalListings: coverage.totalListings,
      remainingListings: complete ? 0 : Math.max(0, (coverage.totalListings ?? 0) - pagesRead * perPage),
      nextPage: coverage.next,
      complete,
    });
  }
  return [...seen.values()];
}
