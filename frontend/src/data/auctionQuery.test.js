import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAuctionQueryParams, queryAuctionsLocally } from './auctionQuery.js';
import { mapAuctionItem } from './api.js';

const DEFAULT_FILTERS = {
  location: '',
  cities: [],
  types: ['residential', 'commercial', 'land', 'industrial'],
  minBudget: 0,
  maxBudget: 100000000,
  banks: [],
  sort: 'ending',
};

test('default filters send only paging and sort', () => {
  assert.deepEqual(buildAuctionQueryParams(DEFAULT_FILTERS, 3, 10), { page: 3, limit: 10, sort: 'deadline_asc' });
});

test('active filters map to backend params', () => {
  const params = buildAuctionQueryParams(
    {
      ...DEFAULT_FILTERS,
      location: ' Adyar , velachery,',
      cities: ['Chennai', 'Madurai'],
      types: ['land'],
      minBudget: 5000000,
      maxBudget: 15000000,
      banks: ['Indian Bank'],
      sort: 'price-desc',
    },
    1,
    10
  );
  assert.deepEqual(params, {
    page: 1,
    limit: 10,
    sort: 'price_desc',
    q: 'Adyar,velachery',
    district: 'Chennai,Madurai',
    type: 'land',
    bank: 'Indian Bank',
    min_price: 5000000,
    max_price: 15000000,
  });
});

test('local fallback pages past 20 and filters like the backend', () => {
  const rows = Array.from({ length: 45 }, (_, i) => ({
    id: i + 1,
    publication_status: 'PUBLISHED',
    district: i % 2 ? 'Chennai' : 'Madurai',
    bank_name: i % 3 ? 'Indian Bank' : 'South Indian Bank',
    asset_category: 'Residential',
    reserve_price_inr: 1000000 + i,
    auction_date: `2999-01-${String((i % 28) + 1).padStart(2, '0')}`,
  }));
  const items = rows.map(mapAuctionItem);

  const all = queryAuctionsLocally(items, { page: 5, limit: 10 });
  assert.equal(all.pagination.total, 45);
  assert.equal(all.pagination.total_pages, 5);
  assert.equal(all.properties.length, 5);
  assert.deepEqual(all.facets.districts, ['Chennai', 'Madurai']);

  const byBank = queryAuctionsLocally(items, { bank: 'indian bank', limit: 50 });
  assert.equal(byBank.pagination.total, 30);
  assert.ok(byBank.properties.every((p) => p.bank === 'Indian Bank'));

  const expired = queryAuctionsLocally(
    [mapAuctionItem({ id: 'x', publication_status: 'PUBLISHED', auction_date: '2000-01-01' })],
    {}
  );
  assert.equal(expired.pagination.total, 0);
});
