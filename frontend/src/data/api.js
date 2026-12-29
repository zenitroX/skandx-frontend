import { GALLERY_POOL, formatLocation } from './propertiesData.js';
import { DEFAULT_SITE_SETTINGS } from '../lib/siteSettings.js';
import { supabase } from '../lib/supabaseClient.js';
import { queryAuctionsLocally } from './auctionQuery.js';
import { formatMapPin } from './mapPin.js';
import { encryptHybridPayload, supportsHybridCrypto } from '../lib/hybridCrypto.js';

// Support external backend URL when frontend is hosted separately (e.g. Vercel -> Render)
export const API_BASE = (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function getAdminAuthHeader() {
  try {
    const sess = sessionStorage.getItem('skandx_admin_session');
    if (sess) {
      const parsed = JSON.parse(sess);
      if (parsed.token) return { Authorization: `Bearer ${parsed.token}` };
    }
  } catch {
    // Ignore session parse error
  }
  return {};
}

function mapAssetCategoryToUiType(assetCategory, groups = DEFAULT_SITE_SETTINGS.asset_groups) {
  const code = String(assetCategory || '').toUpperCase();
  const group = groups.find((g) => Array.isArray(g.categories) && g.categories.includes(code));
  if (group) return group.id;
  const raw = code.toLowerCase();
  if (raw.includes('commercial') || raw.includes('office') || raw.includes('shop')) return 'commercial';
  if (raw.includes('plot') || raw.includes('land') || raw.includes('agricultural')) return 'land';
  if (raw.includes('industrial') || raw.includes('shed') || raw.includes('factory')) return 'industrial';
  return 'residential';
}

export function mapAuctionItem(item, index = 0) {
  const reserve = item.reserve_price_inr != null ? Number(item.reserve_price_inr) : null;
  const emd = item.emd_amount_inr != null ? Number(item.emd_amount_inr) : null;
  const parsedAuctionTime = item.auction_date ? Date.parse(item.auction_date) : NaN;
  const auctionTime = Number.isNaN(parsedAuctionTime) ? null : parsedAuctionTime;
  const daysAhead = auctionTime != null ? (auctionTime - Date.now()) / 86400000 : null;
  const type = item.ui_type || mapAssetCategoryToUiType(item.asset_category);
  const localityParts = [item.village_or_locality, item.district, item.state].filter(Boolean);
  // No location in the notice: leave it empty rather than guessing a state.
  const locality = localityParts.join(', ');

  const meta = item.metadata || item.raw_extracted_json || {};
  // Real photos only (scraper `images` column, then raw/metadata). Placeholders are display-only.
  const sourceImages = Array.isArray(item.images) && item.images.length > 0
    ? item.images
    : (Array.isArray(meta.images) && meta.images.length > 0 ? meta.images : []);
  const hasPlaceholderImages = sourceImages.length === 0;
  const images = hasPlaceholderImages
    ? [GALLERY_POOL[index % GALLERY_POOL.length], GALLERY_POOL[(index + 1) % GALLERY_POOL.length], GALLERY_POOL[0]]
    : sourceImages;

  const rawAreaDesc = String(item.area_description || '').trim();
  const isPureAreaMeasure = /^[\d,.]+\s*(sq\.?\s*ft|sq\.?\s*feet|sqft|sq\.?\s*m|sqm|acres?|cents?|grounds?)\.?$/i.test(rawAreaDesc);
  const cleanAreaDesc = isPureAreaMeasure ? '' : rawAreaDesc;

  const furnishing = item.furnishing || meta.furnishing || null;
  const projectName = item.project_name || meta.project_name || null;
  const builtUpArea = item.built_up_area || meta.built_up_area || (isPureAreaMeasure ? rawAreaDesc : null);
  const beds = item.beds != null ? Number(item.beds) : (meta.beds != null ? Number(meta.beds) : null);
  const baths = item.baths != null ? Number(item.baths) : (meta.baths != null ? Number(meta.baths) : null);
  const videoUrl = item.video_url || item.videoUrl || meta.video_url || meta.videoUrl || null;

  return {
    id: String(item.id || `auction-${index}`),
    slug: item.slug || null,
    title: item.property_title || `${item.bank_name || 'Bank'} Auction Property`,
    badge: meta.badge || 'BANK AUCTION',
    type,
    assetCategory: item.asset_category || null,
    // Possession must come from the notice; never assume physical.
    possessionType: item.possession_type || null,
    locality,
    village: item.village_or_locality || null,
    district: item.district || null,
    state: item.state || null,
    taluk: item.taluk || null,
    pincode: item.pincode || null,
    // Admin rows keep the pin in raw_extracted_json; the public API sends it at the top level.
    mapPin: formatMapPin(
      item.latitude ?? item.raw_extracted_json?.latitude,
      item.longitude ?? item.raw_extracted_json?.longitude,
    ),
    address: item.address || meta.address || cleanAreaDesc || locality,
    bank: item.bank_name || 'Not available',
    branch: item.branch_name || 'Not available',
    assetCode: item.patta_or_door_no || String(item.id || ''),
    contact: item.contact_phone || null,
    officer: item.authorized_officer_name || null,
    reserve,
    previousReserve: item.previous_reserve_price_inr != null ? Number(item.previous_reserve_price_inr) : null,
    priceDropPct: item.price_drop_percentage != null ? Number(item.price_drop_percentage) : null,
    increment: item.bid_increment_inr != null ? Number(item.bid_increment_inr) : null,
    emdPct: reserve && emd ? Math.round((emd / reserve) * 100) : null,
    emd,
    emdLastDate: item.emd_last_date || null,
    inspectionDateInfo: item.inspection_date_info || null,
    area: item.area_sqft != null ? Number(item.area_sqft) : null,
    builtUpArea,
    furnishing,
    projectName,
    beds,
    baths,
    videoUrl,
    areaDescription: item.area_description || null,
    surveyNumbers: Array.isArray(item.survey_numbers) ? item.survey_numbers : [],
    boundaries: item.boundaries || null,
    daysAhead,
    auctionEnd: auctionTime,
    auctionDateIso: item.auction_date || null,
    featured: Boolean(item.is_featured ?? meta.featured),
    verified: (item.publication_status || item.review_status) === 'PUBLISHED',
    status: item.publication_status === 'PENDING_ADMIN_APPROVAL' &&
      ['PENDING_STAFF_REVIEW', 'PENDING_REVIEW', 'NEEDS_MANUAL_REVIEW', 'needs_review'].includes(item.review_status)
      ? item.review_status
      : item.publication_status || item.review_status || 'PENDING_ADMIN_APPROVAL',
    createdAt: item.created_at || item.scraped_at || null,
    verifiedDate: item.created_at ? new Date(item.created_at).toLocaleDateString('en-IN') : 'Not yet confirmed',
    images,
    sourceImages,
    hasPlaceholderImages,
    docs: Array.isArray(item.docs) ? item.docs : (Array.isArray(meta.docs) ? meta.docs : []),
    desc: item.desc || meta.desc || cleanAreaDesc || `SARFAESI bank auction notice for ${item.property_title || 'Bank Foreclosure Asset'} in ${formatLocation(locality) || locality} issued by ${item.bank_name || 'authorized bank'}. Review verification status and risk disclosures before participating.`,
    isLiveApi: true,
    sourcePortal: item.source_portal || null,
    sourceUrl: item.source_pdf_url || null,
    biddingPortalUrl: item.bidding_portal_url || null,
    verificationDimensions: item.verification_dimensions || {},
    riskDisclosures: Array.isArray(item.risk_disclosures) ? item.risk_disclosures : [],
    reviewNotes: item.review_notes || '',
    lastSourceConfirmedAt: item.last_source_confirmed_at || null,
  };
}

// The API sleeps when nobody is using it and can take most of a minute to wake.
const LISTINGS_TIMEOUT_MS = 60000;

/**
 * Fetch one page of live bank auction listings (published only) from the backend API.
 * params follow the /api/v1/auctions contract (page, limit, q, district, type, bank, min_price,
 * max_price, sort, ids, facets). Returns { source, latencyMs, properties, pagination, facets, error }.
 * If the API does not answer, reads the public_auction_listings view (migration 018) instead.
 */
export async function fetchLiveAuctions(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const query = qs.toString();
  const candidateUrls = [];
  if (API_BASE) candidateUrls.push(`${API_BASE}/api/v1/auctions${query ? `?${query}` : ''}`);
  if (import.meta.env.DEV) {
    candidateUrls.push(`http://localhost:8000/api/v1/auctions${query ? `?${query}` : ''}`);
  }
  candidateUrls.push(`/api/v1/auctions${query ? `?${query}` : ''}`);

  for (const endpoint of candidateUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), LISTINGS_TIMEOUT_MS);
      const res = await fetch(endpoint, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) continue;
      const json = await res.json();

      if (json.status === 'success' && Array.isArray(json.data)) {
        const pagination = json.pagination || null;
        const offset = pagination ? (pagination.page - 1) * pagination.limit : 0;
        const mapped = json.data.map((item, i) => mapAuctionItem(item, offset + i));
        return {
          source: json.source || 'SUPABASE_LIVE',
          latencyMs: json.latency_ms || 0,
          properties: mapped,
          pagination,
          facets: json.facets || null,
          error: null,
        };
      }
    } catch {
      // try next candidate
    }
  }

  // The API did not answer: read the public_auction_listings view (migration 018) instead.
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('public_auction_listings')
        .select('*')
        .order('auction_date', { ascending: true });
      if (!error && Array.isArray(data)) {
        const local = queryAuctionsLocally(data.map(mapAuctionItem), params);
        return {
          source: 'SUPABASE_ANON_RLS',
          latencyMs: 0,
          properties: local.properties,
          pagination: local.pagination,
          facets: ['true', '1', true, 1].includes(params.facets) ? local.facets : null,
          error: null,
        };
      }
    } catch {
      // fall through to the error below
    }
  }

  return {
    source: 'ERROR',
    latencyMs: 0,
    properties: [],
    pagination: null,
    facets: null,
    error: 'The listings server did not answer. Please try again in a moment.',
  };
}

/**
 * Fetch a single published listing by id or slug (used when it is not on a page already loaded).
 * Returns the mapped property, or null when it does not exist or cannot be loaded.
 */
export async function fetchAuctionById(idOrSlug) {
  if (!idOrSlug) return null;
  const path = `/api/v1/auctions/${encodeURIComponent(idOrSlug)}`;
  const candidateUrls = [];
  if (API_BASE) candidateUrls.push(`${API_BASE}${path}`);
  if (import.meta.env.DEV) candidateUrls.push(`http://localhost:8000${path}`);
  candidateUrls.push(path);

  for (const endpoint of candidateUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), LISTINGS_TIMEOUT_MS);
      const res = await fetch(endpoint, { headers: { Accept: 'application/json' }, signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.status === 404) return null;
      if (!res.ok) continue;
      const json = await res.json();
      if (json.status === 'success' && json.data) return mapAuctionItem(json.data);
    } catch {
      // try next candidate
    }
  }

  // The API did not answer: read the public_auction_listings view (migration 018) instead.
  if (supabase) {
    try {
      const column = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug) || /^\d+$/.test(idOrSlug) ? 'id' : 'slug';
      const { data, error } = await supabase
        .from('public_auction_listings')
        .select('*')
        .eq(column, idOrSlug)
        .maybeSingle();
      if (!error && data) return mapAuctionItem(data);
    } catch {
      // ignore
    }
  }

  return null;
}

async function getCustomerAuthHeader() {
  if (!supabase) return {};
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) return { Authorization: `Bearer ${token}` };
  } catch {
    // Ignore session lookup error
  }
  return {};
}

export function getStaffGeminiKeyApi(signal) {
  return requestJson('/api/admin/staff-gemini-key', { adminAuth: true, cache: 'no-store', signal });
}

export function updateStaffGeminiKeyApi(action, key) {
  return requestJson('/api/admin/staff-gemini-key', {
    adminAuth: true, method: 'POST', body: JSON.stringify({ action, key }),
  });
}

export function suggestStaffCandidateFieldsApi(candidateId, signal) {
  return requestJson('/api/admin/staff-candidate-ai', {
    adminAuth: true, method: 'POST', signal,
    body: JSON.stringify({ candidate_id: candidateId, share_source: true }),
  });
}

export function inviteStaffApi(email) {
  return requestJson('/api/admin/staff-invite', {
    adminAuth: true, method: 'POST', body: JSON.stringify({ email }),
  });
}

export function updateStaffCandidateAssignmentApi(payload) {
  return requestJson('/api/admin/staff-candidate-assignments', {
    adminAuth: true, method: 'POST', body: JSON.stringify(payload),
  });
}

export function fetchStaffCandidateTemplatesApi(signal) {
  return requestJson('/api/admin/staff-candidate-templates', { adminAuth: true, cache: 'no-store', signal });
}

export function fetchStaffCandidatesApi(signal, templateId) {
  const query = templateId ? `?template_id=${encodeURIComponent(templateId)}` : '';
  return requestJson(`/api/admin/staff-candidates${query}`, { adminAuth: true, cache: 'no-store', signal });
}

export function reviewStaffCandidateApi(payload) {
  return requestJson('/api/admin/staff-candidates', {
    adminAuth: true,
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

async function requestJson(path, { adminAuth = false, customerAuth = false, headers = {}, ...init } = {}) {
  const authHeaders = adminAuth
    ? getAdminAuthHeader()
    : customerAuth
      ? await getCustomerAuthHeader()
      : {};
  const options = {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...authHeaders,
      ...headers,
    },
  };
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, options);
  } catch (networkError) {
    // In local dev the deployed API refuses localhost (CORS); fall back to the local backend.
    // Only unreachable-server errors retry; real HTTP answers (401, 500…) are returned as-is.
    if (!import.meta.env.DEV || !API_BASE) throw networkError;
    res = await fetch(`http://localhost:8000${path}`, options);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Admin: Authenticate for admin.skandx.com portal (fails closed on invalid credentials or network error).
 */
export async function loginAdminApi(email, password) {
  let payload = { email, password };
  if (supportsHybridCrypto()) {
    try {
      const keyRes = await requestJson('/api/auth/public-key');
      if (keyRes?.publicKey) {
        const encryptedPayload = await encryptHybridPayload({ email, password }, keyRes.publicKey);
        payload = { encryptedPayload };
      }
    } catch {
      // Fallback to standard JSON over TLS if public key endpoint is unavailable
    }
  }
  return requestJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Submit customer inquiry / advisor connection request via POST /api/v1/leads.
 */
export async function submitLeadApi(leadData) {
  return requestJson('/api/v1/leads', {
    method: 'POST',
    customerAuth: true,
    body: JSON.stringify(leadData),
  });
}

/**
 * Fetch authenticated customer's own leads via GET /api/v1/me/leads.
 */
export async function fetchMyLeadsApi() {
  return requestJson('/api/v1/me/leads', { customerAuth: true });
}

/** Permanently delete the signed-in customer's account via DELETE /api/v1/me. */
export async function deleteMyAccountApi() {
  return requestJson('/api/v1/me', { method: 'DELETE', customerAuth: true });
}

/**
 * Admin: Fetch active advisors from GET /api/admin/advisors.
 */
export async function fetchAdminAdvisorsApi() {
  return requestJson('/api/admin/advisors', { adminAuth: true });
}

/**
 * Admin: Verify, edit, and publish or reject a scraped property via PATCH /api/admin/properties.
 */
export async function verifyPropertyApi(id, status = 'PUBLISHED', updatedFields = {}) {
  return requestJson('/api/admin/properties', {
    method: 'PATCH',
    adminAuth: true,
    body: JSON.stringify({ id, status, ...updatedFields }),
  });
}

/**
 * Admin: Persist lead status and optional notes via PATCH /api/admin/leads.
 */
export async function updateLeadStatusApi(id, status, notes = undefined) {
  const body = { id, status };
  if (notes !== undefined) body.notes = notes;
  return requestJson('/api/admin/leads', {
    method: 'PATCH',
    adminAuth: true,
    body: JSON.stringify(body),
  });
}

/**
 * Admin: Trigger on-demand scraper run.
 */
export async function triggerScrapeApi(selection = 'all') {
  return requestJson('/api/scrape/trigger', {
    method: 'POST',
    adminAuth: true,
    body: JSON.stringify(typeof selection === "number" ? { template_id: selection } : { portal: selection }),
  });
}

/**
 * Admin: Fetch all properties (including needs_review, published, archived/hidden) from GET /api/admin/properties.
 */
export async function fetchAdminPropertiesApi(id) {
  const query = id ? `?id=${encodeURIComponent(id)}` : '';
  const data = await requestJson(`/api/admin/properties${query}`, { adminAuth: true });
  const rows = Array.isArray(data.data) ? data.data : Array.isArray(data.properties) ? data.properties : [];
  return rows.map(mapAuctionItem);
}

/**
 * Admin: Delete or archive a property listing via DELETE /api/admin/properties?id=...
 */
export async function deletePropertyApi(id) {
  return requestJson(`/api/admin/properties?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    adminAuth: true,
  });
}

/**
 * Admin: Fetch a remote notice PDF as a Blob via the protected /api/admin/pdf-proxy endpoint.
 */
export async function fetchAdminPdfBlobApi(rawUrl) {
  const res = await fetch(`${API_BASE}/api/admin/pdf-proxy?url=${encodeURIComponent(rawUrl)}`, {
    headers: { ...getAdminAuthHeader() },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  // Force the PDF type: a blob: URL runs in our origin, so a proxied HTML page must never render as HTML.
  return new Blob([await res.blob()], { type: 'application/pdf' });
}

/**
 * Admin: Fetch recent scraper runs from Supabase `scrape_runs` table (or backend endpoint if available).
 */
/**
 * Admin: Fetch recent scraper runs + live backend crawler logs from GET /api/scrape/runs.
 */
export async function fetchScrapeRunsStatusApi(limit = 10) {
  try {
    const res = await fetch(`${API_BASE}/api/scrape/runs?limit=${limit}`, {
      cache: 'no-store',
      headers: { ...getAdminAuthHeader() },
    });
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      const runs = Array.isArray(json.runs) ? json.runs : (Array.isArray(json.data) ? json.data : []);
      const logs = Array.isArray(json.logs) ? json.logs : [];
      const localCrawlerRunning = Boolean(json.local_crawler_running);
      return { runs, logs, localCrawlerRunning };
    }
  } catch {
    // Fall through to Supabase client if backend unavailable
  }
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('scrape_runs')
        .select('*')
        .order('started_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        return { runs: data, logs: [], localCrawlerRunning: false };
      }
    } catch {
      // Ignore if RLS blocks anon read
    }
  }
  return { runs: [], logs: [], localCrawlerRunning: false };
}

export async function fetchScrapeRunsApi(limit = 10) {
  const { runs } = await fetchScrapeRunsStatusApi(limit);
  return runs;
}

/**
 * Admin: Fetch admin-configurable auto-scrape schedule.
 */
export async function fetchScrapeTemplatesApi() {
  try {
    return await requestJson('/api/scrape/templates', { cache: 'no-store', adminAuth: true });
  } catch (error) {
    if (error.status === 404) return { enabled: false, templates: [] };
    throw error;
  }
}

export async function fetchScrapeScheduleApi() {
  const data = await requestJson('/api/scrape/schedule', {
    cache: 'no-store',
    adminAuth: true,
  });
  return data.schedule;
}

/**
 * Admin: Update auto-scrape schedule (enabled, interval_hours, portal).
 */
export async function updateScrapeScheduleApi(schedule) {
  const data = await requestJson('/api/scrape/schedule', {
    method: 'PATCH',
    adminAuth: true,
    body: JSON.stringify(schedule),
  });
  return data.schedule;
}

/**
 * Admin: Fetch leads with pagination support.
 */
export async function fetchAdminLeadsApi(limit = 100, offset = 0) {
  return requestJson(`/api/admin/leads?limit=${limit}&offset=${offset}`, { adminAuth: true });
}

/**
 * Admin (SUPER_ADMIN): Fetch staff/team accounts from GET /api/admin/users.
 */
export async function fetchAdminUsersApi() {
  return requestJson('/api/admin/users', { adminAuth: true });
}

/**
 * Admin (SUPER_ADMIN): Create a staff/admin user via POST /api/admin/users.
 */
export async function createAdminUserApi(payload) {
  return requestJson('/api/admin/users', {
    method: 'POST',
    adminAuth: true,
    body: JSON.stringify(payload),
  });
}

/**
 * Admin (SUPER_ADMIN): Update a staff/admin user via PATCH /api/admin/users.
 */
export async function updateAdminUserApi(payload) {
  return requestJson('/api/admin/users', {
    method: 'PATCH',
    adminAuth: true,
    body: JSON.stringify(payload),
  });
}

/**
 * Admin (SUPER_ADMIN): Change the desk contact details via PATCH /api/admin/site-settings.
 */
export async function updateContactSettingsApi(changes) {
  return requestJson('/api/admin/site-settings', {
    method: 'PATCH',
    adminAuth: true,
    body: JSON.stringify(changes),
  });
}
