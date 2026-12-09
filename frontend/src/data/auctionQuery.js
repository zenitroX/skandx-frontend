// Shared query contract for GET /api/v1/auctions (skandx-backend _filter_and_paginate_auctions).
// The listings page pages and filters on the server; queryAuctionsLocally mirrors the same rules
// for the Supabase anon fallback so both paths return the same shape.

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

const splitTerms = (value) =>
  String(value || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== 'all');

/**
 * Apply the backend's filter/sort/page rules to already-mapped listings (Supabase fallback).
 * Returns { properties, pagination, facets }.
 */
export function queryAuctionsLocally(items, params = {}, now = Date.now()) {
  const includeExpired = ['true', '1'].includes(String(params.include_expired || '').toLowerCase());
  const ids = params.ids ? new Set(splitTerms(params.ids)) : null;

  const visible = (items || []).filter((p) => {
    if (!(p.verified && p.status === 'PUBLISHED')) return false;
    if (ids && !ids.has(String(p.id).toLowerCase())) return false;
    if (!includeExpired && !ids && p.auctionEnd != null && p.auctionEnd < now) return false;
    return true;
  });

  const facetMap = (key) => {
    const seen = new Map();
    for (const p of visible) {
      const raw = String(p[key] || '').trim();
      if (raw && !seen.has(raw.toLowerCase())) seen.set(raw.toLowerCase(), raw);
    }
    return Array.from(seen.values()).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  };
  const facets = { districts: facetMap('district'), banks: facetMap('bank') };

  const qTerms = splitTerms(params.q);
  const districts = splitTerms(params.district);
  const types = splitTerms(params.type);
  const banks = splitTerms(params.bank);
  const minPrice = params.min_price !== undefined && params.min_price !== '' ? Number(params.min_price) : null;
  const maxPrice = params.max_price !== undefined && params.max_price !== '' ? Number(params.max_price) : null;

  let result = visible.filter((p) => {
    if (qTerms.length) {
      const hay = [p.title, p.district, p.state, p.locality, p.address, p.bank, p.assetCode].join(' ').toLowerCase();
      if (!qTerms.some((t) => hay.includes(t))) return false;
    }
    if (districts.length) {
      const loc = [p.district, p.state, p.locality].join(' ').toLowerCase();
      if (!districts.some((d) => loc.includes(d))) return false;
    }
    if (types.length) {
      const category = String(p.assetCategory || '').toLowerCase();
      const match = types.some((t) => (ALL_UI_TYPES.includes(t) ? p.type === t : category.includes(t)));
      if (!match) return false;
    }
    if (banks.length && !banks.includes(String(p.bank || '').trim().toLowerCase())) return false;
    const price = p.reserve || 0;
    if (minPrice != null && !Number.isNaN(minPrice) && price < minPrice) return false;
    if (maxPrice != null && !Number.isNaN(maxPrice) && price > maxPrice) return false;
    return true;
  });

  const sort = params.sort || 'deadline_asc';
  if (sort === 'price_asc') result.sort((a, b) => (a.reserve || 0) - (b.reserve || 0));
  else if (sort === 'price_desc') result.sort((a, b) => (b.reserve || 0) - (a.reserve || 0));
  else if (sort === 'newest') result.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  else result.sort((a, b) => (a.auctionEnd ?? Infinity) - (b.auctionEnd ?? Infinity));

  const page = Math.max(1, parseInt(params.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(params.limit, 10) || 20));
  const total = result.length;
  const start = (page - 1) * limit;
  return {
    properties: result.slice(start, start + limit),
    pagination: { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) },
    facets,
  };
}
