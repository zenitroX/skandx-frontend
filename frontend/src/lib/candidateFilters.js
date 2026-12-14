// Date filters, sorting and labels for the Staff Workspace candidate list.
// All day boundaries use the browser's local time (IST for the team).

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_MS = 24 * 60 * 60 * 1000;

export const FETCHED_FILTERS = [
  ['all', 'Any time'],
  ['latest', 'Latest run'],
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['week', 'Last 7 days'],
];

export const AUCTION_FILTERS = [
  ['all', 'Any auction date'],
  ['upcoming', 'Auction upcoming'],
  ['week', 'Auction in next 7 days'],
  ['passed', 'Auction date passed'],
  ['missing', 'Auction date missing'],
];

export const SORT_OPTIONS = [
  ['fetched', 'Newest fetched first'],
  ['auction', 'Auction date, soonest first'],
];

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function validDate(year, month, day, hours = 0, minutes = 0) {
  const date = new Date(year, month, day, hours, minutes);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
}

/** Parse the scraped auction date: ISO, dd-mm-yyyy, dd/mm/yyyy, dd.mm.yyyy or "18 Dec 2026", with an optional time. */
export function parseAuctionDate(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  const time = text.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?/i);
  let hours = time ? Number(time[1]) : 0;
  const minutes = time ? Number(time[2]) : 0;
  if (time?.[3]) {
    const pm = time[3].toLowerCase().startsWith('p');
    if (hours === 12) hours = pm ? 12 : 0;
    else if (pm) hours += 12;
  }
  if (hours > 23 || minutes > 59) { hours = 0; }

  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return validDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hours, minutes);
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (match) return validDate(Number(match[3]), Number(match[2]) - 1, Number(match[1]), hours, minutes);
  match = text.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{4})/);
  if (match) {
    const month = MONTHS.indexOf(match[2].slice(0, 3).toLowerCase());
    if (month >= 0) return validDate(Number(match[3]), month, Number(match[1]), hours, minutes);
  }
  return null;
}

export function fetchedAt(candidate) {
  const date = new Date(candidate?.created_at ?? '');
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Today", "Yesterday" or "12 Dec", for the day a candidate was fetched. */
export function fetchedDayLabel(date, now = new Date()) {
  if (!date) return 'Unknown date';
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  });
}

export function fetchedTimeLabel(date) {
  return date ? date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
}

/** Auction date status for the list badge: passed, soon (within 7 days), upcoming or missing. */
export function auctionStatus(candidate, now = new Date()) {
  const date = parseAuctionDate(candidate?.draft_fields?.auction_date);
  if (!date) return { state: 'missing', date: null };
  const today = startOfDay(now);
  if (date < today) return { state: 'passed', date };
  return { state: date - today < 7 * DAY_MS ? 'soon' : 'upcoming', date };
}

/** The scrape run whose candidates were fetched most recently. */
export function latestRunId(candidates) {
  let latest = null;
  for (const item of candidates ?? []) {
    const date = fetchedAt(item);
    if (date && (!latest || date > latest.date)) latest = { date, run: item.scrape_run_id };
  }
  return latest?.run ?? null;
}

function matchesFetched(candidate, filter, now, latestRun) {
  if (filter === 'all') return true;
  if (filter === 'latest') return latestRun != null && candidate.scrape_run_id === latestRun;
  const date = fetchedAt(candidate);
  if (!date) return false;
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (filter === 'today') return days === 0;
  if (filter === 'yesterday') return days === 1;
  if (filter === 'week') return days >= 0 && days < 7;
  return true;
}

function matchesAuction(candidate, filter, now) {
  if (filter === 'all') return true;
  const { state } = auctionStatus(candidate, now);
  if (filter === 'upcoming') return state === 'soon' || state === 'upcoming';
  if (filter === 'week') return state === 'soon';
  return state === filter;
}

/** Apply the fetched-date and auction-date filters, then sort. */
export function filterCandidates(candidates, { fetched = 'all', auction = 'all', sort = 'fetched' } = {}, now = new Date()) {
  const latestRun = fetched === 'latest' ? latestRunId(candidates) : null;
  const rows = (candidates ?? []).filter((item) => (
    matchesFetched(item, fetched, now, latestRun) && matchesAuction(item, auction, now)
  ));
  const time = (date) => (date ? date.getTime() : null);
  return rows.sort((a, b) => {
    if (sort === 'auction') {
      const left = time(parseAuctionDate(a.draft_fields?.auction_date));
      const right = time(parseAuctionDate(b.draft_fields?.auction_date));
      if (left !== right) {
        if (left == null) return 1;
        if (right == null) return -1;
        return left - right;
      }
    }
    return (time(fetchedAt(b)) ?? 0) - (time(fetchedAt(a)) ?? 0);
  });
}

/** How many candidates each fetched filter would show, for the chip counts. */
export function fetchedCounts(candidates, now = new Date()) {
  const latestRun = latestRunId(candidates);
  return Object.fromEntries(FETCHED_FILTERS.map(([key]) => [
    key, (candidates ?? []).filter((item) => matchesFetched(item, key, now, latestRun)).length,
  ]));
}
