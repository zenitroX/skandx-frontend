// Query contract for GET /api/v1/auctions (skandx-backend _filter_and_paginate_auctions).
// The listings page pages and filters on the server.

export const ALL_UI_TYPES = ['residential', 'commercial', 'land', 'industrial'];
export const MAX_PRICE_SENTINEL = 100000000;

const SORT_TO_API = {
  ending: 'deadline_asc',
  featured: 'deadline_asc',
  'price-asc': 'price_asc',
  'price-desc': 'price_desc',
};

const joinTerms = (values) =>
  (values || [])
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(',');

/** Translate the listings UI filter state into /api/v1/auctions query params. */
export function buildAuctionQueryParams(filters = {}, page = 1, limit = 10) {
  const params = { page, limit, sort: SORT_TO_API[filters.sort] || 'deadline_asc' };

  const q = joinTerms(String(filters.location || '').split(','));
  if (q) params.q = q;

  const district = joinTerms(filters.cities);
  if (district) params.district = district;

  const types = (filters.types || []).filter((t) => ALL_UI_TYPES.includes(t));
  if (types.length > 0 && types.length < ALL_UI_TYPES.length) params.type = types.join(',');

  const bank = joinTerms(filters.banks);
  if (bank) params.bank = bank;

  if (Number(filters.minBudget) > 0) params.min_price = Number(filters.minBudget);
  if (Number(filters.maxBudget) > 0 && Number(filters.maxBudget) < MAX_PRICE_SENTINEL) {
    params.max_price = Number(filters.maxBudget);
  }
  return params;
}
