// Helper to build stable Unsplash image URLs for missing-photo fallback
export function unsplash(id, w = 900) {
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=75`;
}

// Shared interior / secondary shots used as fallback when a notice lacks photos
export const GALLERY_POOL = [
  unsplash('photo-1600607687939-ce8a6c25118c'),
  unsplash('photo-1554995207-c18c203602cb'),
  unsplash('photo-1600121848594-d8644e57abab'),
  unsplash('photo-1584622650111-993a426fbf0a'),
  unsplash('photo-1600566752355-35792bedcfea'),
  unsplash('photo-1600585154526-990dced4db0d'),
  unsplash('photo-1512917774080-9991f1c4c750'),
  unsplash('photo-1600596542815-ffad4c1539a9'),
];

// Format Price in Indian system: ₹78.00 Lakhs / ₹1.45 Crores
export function formatPrice(n) {
  if (n == null || isNaN(n)) return '—';
  if (n >= 10000000) {
    const val = (n / 10000000).toFixed(2);
    return `₹ ${val} Crores`;
  }
  const val = (n / 100000).toFixed(2);
  return `₹ ${val} Lakhs`;
}

// Compact price for cards: ₹78.00 Lakhs / ₹1.45 Cr
export function formatPriceShort(n) {
  if (n == null || isNaN(n)) return '—';
  if (n >= 10000000) {
    const val = (n / 10000000).toFixed(2);
    return `₹ ${val} Cr`;
  }
  const val = (n / 100000).toFixed(2);
  return `₹ ${val} Lakhs`;
}

export function formatRupees(n) {
  if (n == null || isNaN(n)) return '—';
  return '₹ ' + Number(n).toLocaleString('en-IN');
}

export function formatSqft(n) {
  return n ? Number(n).toLocaleString('en-IN') + ' sq.ft' : '—';
}

export function typeLabel(t) {
  const map = {
    residential: 'Residential',
    commercial: 'Commercial',
    land: 'Land / Plot',
    industrial: 'Industrial',
  };
  return map[t] || t;
}

// Calculate remaining time object
export function timeRemaining(endTs) {
  let total = endTs - Date.now();
  if (total < 0) total = 0;
  const d = Math.floor(total / 86400000);
  const h = Math.floor((total % 86400000) / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  const s = Math.floor((total % 60000) / 1000);
  return { d, h, m, s, total };
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatLocation(loc) {
  if (!loc || typeof loc !== 'string') return '';
  const seen = new Set();
  return loc
    .split(',')
    .map((s) => s.trim())
    .filter((s) => {
      if (!s) return false;
      const key = s.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

export function safeHttpUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function formatInrExact(n, fallback = 'On request') {
  if (n == null || Number.isNaN(Number(n))) return fallback;
  return `₹${Number(n).toLocaleString('en-IN')}`;
}

export function getYoutubeEmbedUrl(url) {
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  const ytMatch = safe.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const vimeoMatch = safe.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  return null;
}

const PLACEHOLDER_TOKENS = new Set(['unknown', 'na', 'n/a', 'none', 'null', 'nil', '-', '--']);

export function isPlaceholderText(val) {
  if (!val || typeof val !== 'string') return true;
  const cleaned = val.trim().toLowerCase();
  return !cleaned || PLACEHOLDER_TOKENS.has(cleaned);
}

export function getPublishedLocationOptions(properties) {
  const locations = new Map();
  for (const property of properties) {
    if (!property.verified || property.status !== 'PUBLISHED') continue;
    for (const value of [property.state, property.district]) {
      if (isPlaceholderText(value) || value.includes(',')) continue;
      const location = value.trim().replace(/\s+/g, ' ');
      const key = location.toLowerCase();
      if (!locations.has(key)) locations.set(key, location);
    }
  }
  return [...locations.values()].sort((a, b) => a.localeCompare(b));
}

export function formatCleanLocation(loc, fallback = '') {
  if (!loc || typeof loc !== 'string') return fallback;
  const seen = new Set();
  const parts = loc
    .split(',')
    .map((s) => s.trim())
    .filter((s) => {
      if (isPlaceholderText(s)) return false;
      const key = s.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return parts.length > 0 ? parts.join(', ') : fallback;
}

export function formatPossessionLabel(val, fallback = 'As per notice') {
  if (isPlaceholderText(val)) return fallback;
  const trimmed = String(val).trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'physical') return 'Physical';
  if (lower === 'symbolic') return 'Symbolic';
  if (lower === 'unknown') return fallback;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

export function scrollMainToTop(instant = false) {
  const behavior = instant ? 'auto' : 'smooth';
  document.getElementById('main')?.scrollTo({ top: 0, behavior });
  window.scrollTo({ top: 0, behavior });
}
