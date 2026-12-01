import { GALLERY_POOL } from './propertiesData';
import { supabase } from '../lib/supabaseClient';

// Support external backend URL when frontend is hosted separately (e.g. Vercel -> Render)
export const API_BASE = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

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

function mapAssetCategoryToUiType(assetCategory) {
  const raw = String(assetCategory || '').toLowerCase();
  if (raw.includes('commercial') || raw.includes('office') || raw.includes('shop')) return 'commercial';
  if (raw.includes('plot') || raw.includes('land') || raw.includes('agricultural')) return 'land';
  if (raw.includes('industrial') || raw.includes('shed') || raw.includes('factory')) return 'industrial';
  return 'residential';
}

function mapAuctionItem(item, index) {
  const reserve = item.reserve_price_inr != null ? Number(item.reserve_price_inr) : null;
  const emd = item.emd_amount_inr != null ? Number(item.emd_amount_inr) : null;
  const auctionTime = item.auction_date ? new Date(item.auction_date).getTime() : null;
  const daysAhead = auctionTime != null ? (auctionTime - Date.now()) / 86400000 : null;
  const type = item.ui_type || mapAssetCategoryToUiType(item.asset_category);
  const localityParts = [item.village_or_locality, item.district, item.state].filter(Boolean);
  const locality = localityParts.length > 0 ? localityParts.join(', ') : 'Tamil Nadu';

  const meta = item.metadata || item.raw_extracted_json || {};
  const images = Array.isArray(item.images) && item.images.length > 0
    ? item.images
    : (Array.isArray(meta.images) && meta.images.length > 0
        ? meta.images
        : [GALLERY_POOL[index % GALLERY_POOL.length], GALLERY_POOL[(index + 1) % GALLERY_POOL.length], GALLERY_POOL[0]]);

  const rawAreaDesc = String(item.area_description || '').trim();
  const isPureAreaMeasure = /^[\d,.]+\s*(sq\.?\s*ft|sq\.?\s*feet|sqft|sq\.?\s*m|sqm|acres?|cents?|grounds?)\.?$/i.test(rawAreaDesc);
  const cleanAreaDesc = isPureAreaMeasure ? '' : rawAreaDesc;

  const furnishing = item.furnishing || meta.furnishing || 'NA';
  const projectName = item.project_name || meta.project_name || 'NA';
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
    possessionType: item.possession_type || 'Physical',
    locality,
    district: item.district || null,
    taluk: item.taluk || null,
    pincode: item.pincode || null,
    address: item.address || meta.address || cleanAreaDesc || locality,
    bank: item.bank_name || 'Not available',
    branch: item.branch_name || 'Not available',
    assetCode: item.patta_or_door_no || String(item.id || ''),
    contact: item.contact_phone || '1800 - 202 - SKANDX',
    officer: item.authorized_officer_name || 'Auction Advisory Desk',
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
    featured: index < 4,
    verified: (item.publication_status || item.review_status) === 'PUBLISHED',
    status: item.publication_status || item.review_status || 'PENDING_ADMIN_APPROVAL',
    createdAt: item.created_at || item.scraped_at || null,
    verifiedDate: item.created_at ? new Date(item.created_at).toLocaleDateString('en-IN') : 'Not yet confirmed',
    images,
    desc: item.desc || meta.desc || cleanAreaDesc || `SARFAESI bank auction notice for ${item.property_title || 'Bank Foreclosure Asset'} in ${locality} issued by ${item.bank_name || 'authorized bank'}. Review verification status and risk disclosures before participating.`,
    isLiveApi: true,
    sourcePortal: item.source_portal || null,
    sourceUrl: item.source_pdf_url || null,
    biddingPortalUrl: item.bidding_portal_url || null,
    verificationDimensions: item.verification_dimensions || {},
    riskDisclosures: Array.isArray(item.risk_disclosures) ? item.risk_disclosures : [],
    lastSourceConfirmedAt: item.last_source_confirmed_at || null,
  };
}

/**
 * Fetch live bank auction listings for customers (published only, loaded directly from Supabase / Backend API).
 */
export async function fetchLiveAuctions(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const query = qs.toString();
  const primaryBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  const candidateUrls = [];
  if (primaryBase) candidateUrls.push(`${primaryBase}/api/v1/auctions${query ? `?${query}` : ''}`);
  candidateUrls.push(`http://localhost:8000/api/v1/auctions${query ? `?${query}` : ''}`);
  candidateUrls.push(`/api/v1/auctions${query ? `?${query}` : ''}`);

  let lastErr = null;
  for (const endpoint of candidateUrls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(endpoint, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) continue;
      const json = await res.json();

      if (json.status === 'success' && Array.isArray(json.data)) {
        const mapped = json.data.map(mapAuctionItem);
        return {
          source: json.source || 'SUPABASE_LIVE',
          latencyMs: json.latency_ms || 0,
          properties: mapped,
          error: null,
        };
      }
    } catch (err) {
      lastErr = err;
    }
  }

  // Fallback to direct Supabase anon-key query (governed by RLS) if backend API is unavailable
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('properties')
        .select('*')
        .eq('publication_status', 'PUBLISHED')
        .order('auction_date', { ascending: true });
      if (!error && Array.isArray(data)) {
        return {
          source: 'SUPABASE_ANON_RLS',
          latencyMs: 0,
          properties: data.map(mapAuctionItem),
          error: null,
        };
      }
      if (error) lastErr = new Error(error.message);
    } catch (err) {
      lastErr = err;
    }
  }

  return {
    source: 'ERROR',
    latencyMs: 0,
    properties: [],
    error: lastErr instanceof Error ? lastErr.message : 'Failed to load auction listings',
  };
}

/**
 * Admin: Authenticate for admin.skandx.com portal (fails closed on invalid credentials or network error).
 */
export async function loginAdminApi(email, password) {
  const res = await fetch(`${API_BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Login failed (HTTP ${res.status})`);
  }
  return data;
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

/**
 * Submit customer inquiry / advisor connection request via POST /api/v1/leads.
 */
export async function submitLeadApi(leadData) {
  const authHeaders = await getCustomerAuthHeader();
  const res = await fetch(`${API_BASE}/api/v1/leads`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(leadData),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Fetch authenticated customer's own leads via GET /api/v1/me/leads.
 */
export async function fetchMyLeadsApi() {
  const authHeaders = await getCustomerAuthHeader();
  const res = await fetch(`${API_BASE}/api/v1/me/leads`, {
    headers: { ...authHeaders },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Admin: Fetch active advisors from GET /api/admin/advisors.
 */
export async function fetchAdminAdvisorsApi() {
  const res = await fetch(`${API_BASE}/api/admin/advisors`, {
    headers: { ...getAdminAuthHeader() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Admin: Verify, edit, and publish or reject a scraped property via PATCH /api/admin/properties.
 */
export async function verifyPropertyApi(id, status = 'PUBLISHED', updatedFields = {}) {
  const res = await fetch(`${API_BASE}/api/admin/properties`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeader(),
    },
    body: JSON.stringify({ id, status, ...updatedFields }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Admin: Persist lead status and optional notes via PATCH /api/admin/leads.
 */
export async function updateLeadStatusApi(id, status, notes = undefined) {
  const body = { id, status };
  if (notes !== undefined) body.notes = notes;
  const res = await fetch(`${API_BASE}/api/admin/leads`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeader(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Admin: Trigger on-demand scraper run.
 */
export async function triggerScrapeApi(portal = 'all') {
  const res = await fetch(`${API_BASE}/api/scrape/trigger`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeader(),
    },
    body: JSON.stringify({ portal }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Admin: Fetch all properties (including needs_review, published, archived/hidden) from GET /api/admin/properties.
 */
export async function fetchAdminPropertiesApi() {
  const res = await fetch(`${API_BASE}/api/admin/properties`, {
    headers: { ...getAdminAuthHeader() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const rows = Array.isArray(data.data) ? data.data : Array.isArray(data.properties) ? data.properties : [];
  return rows.map(mapAuctionItem);
}

/**
 * Admin: Delete or archive a property listing via DELETE /api/admin/properties?id=...
 */
export async function deletePropertyApi(id) {
  const res = await fetch(`${API_BASE}/api/admin/properties?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { ...getAdminAuthHeader() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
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
export async function fetchScrapeScheduleApi() {
  const res = await fetch(`${API_BASE}/api/scrape/schedule`, {
    cache: 'no-store',
    headers: { ...getAdminAuthHeader() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data.schedule;
}

/**
 * Admin: Update auto-scrape schedule (enabled, interval_hours, portal).
 */
export async function updateScrapeScheduleApi(schedule) {
  const res = await fetch(`${API_BASE}/api/scrape/schedule`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...getAdminAuthHeader(),
    },
    body: JSON.stringify(schedule),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data.schedule;
}

/**
 * Admin: Fetch leads with pagination support.
 */
export async function fetchAdminLeadsApi(limit = 100, offset = 0) {
  const res = await fetch(`${API_BASE}/api/admin/leads?limit=${limit}&offset=${offset}`, {
    headers: {
      ...getAdminAuthHeader(),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}
