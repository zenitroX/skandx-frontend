import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  auctionStatus, fetchedCounts, fetchedDayLabel, filterCandidates, latestRunId, parseAuctionDate,
} from './candidateFilters.js';

const now = new Date(2026, 11, 14, 15, 0); // 14 Dec 2026, 3 pm local
const at = (day, hour = 10) => new Date(2026, 11, day, hour, 0).toISOString();
const row = (id, createdDay, run, auctionDate, hour) => ({
  id, created_at: at(createdDay, hour), scrape_run_id: run, draft_fields: { auction_date: auctionDate },
});

const rows = [
  row('a', 14, 'run-3', '2026-12-20', 10),
  row('b', 14, 'run-2', '15-12-2026 11:00 AM', 8),
  row('c', 13, 'run-1', '10/12/2026', 9),
  row('d', 10, 'run-0', ''),
  row('e', 2, 'run-x', '18 Jan 2027'),
];

test('parses the auction date formats banks use', () => {
  assert.deepEqual(parseAuctionDate('2026-12-20T11:30:00'), new Date(2026, 11, 20, 11, 30));
  assert.deepEqual(parseAuctionDate('15-12-2026 02:30 PM'), new Date(2026, 11, 15, 14, 30));
  assert.deepEqual(parseAuctionDate('10/12/2026'), new Date(2026, 11, 10));
  assert.deepEqual(parseAuctionDate('18th Jan, 2027'), new Date(2027, 0, 18));
  assert.equal(parseAuctionDate('31-02-2026'), null);
  assert.equal(parseAuctionDate('As per notice'), null);
  assert.equal(parseAuctionDate(null), null);
});

test('labels the fetch day as today, yesterday or a date', () => {
  assert.equal(fetchedDayLabel(new Date(2026, 11, 14, 1), now), 'Today');
  assert.equal(fetchedDayLabel(new Date(2026, 11, 13, 23), now), 'Yesterday');
  assert.equal(fetchedDayLabel(new Date(2026, 11, 2), now), '2 Dec');
  assert.equal(fetchedDayLabel(null, now), 'Unknown date');
});

test('filters by when the candidate was fetched', () => {
  const ids = (options) => filterCandidates(rows, options, now).map(({ id }) => id);
  assert.deepEqual(ids({ fetched: 'today' }), ['a', 'b']);
  assert.deepEqual(ids({ fetched: 'yesterday' }), ['c']);
  assert.deepEqual(ids({ fetched: 'week' }), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids({ fetched: 'latest' }), ['a']);
  assert.equal(latestRunId(rows), 'run-3');
});

test('filters by auction date and sorts soonest first', () => {
  const ids = (options) => filterCandidates(rows, options, now).map(({ id }) => id);
  assert.deepEqual(ids({ auction: 'passed' }), ['c']);
  assert.deepEqual(ids({ auction: 'missing' }), ['d']);
  assert.deepEqual(ids({ auction: 'week' }), ['a', 'b']);
  assert.deepEqual(ids({ auction: 'upcoming', sort: 'auction' }), ['b', 'a', 'e']);
  assert.deepEqual(ids({ sort: 'auction' }), ['c', 'b', 'a', 'e', 'd']);
  assert.equal(auctionStatus(rows[4], now).state, 'upcoming');
});

test('counts each fetched filter for the chips', () => {
  assert.deepEqual(fetchedCounts(rows, now), { all: 5, latest: 1, today: 2, yesterday: 1, week: 4 });
  assert.deepEqual(fetchedCounts(null, now), { all: 0, latest: 0, today: 0, yesterday: 0, week: 0 });
});
