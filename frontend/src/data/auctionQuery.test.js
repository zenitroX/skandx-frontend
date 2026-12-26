import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAuctionQueryParams } from './auctionQuery.js';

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
