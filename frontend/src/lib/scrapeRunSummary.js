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
