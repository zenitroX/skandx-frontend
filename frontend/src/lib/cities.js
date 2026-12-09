/**
 * Preferred-city helpers.
 *
 * A buyer's preferred locations are stored as a single comma-separated string
 * in `user.city` (e.g. "Chennai, Tiruvannamalai") so older single-city
 * profiles, Supabase user metadata, and the complete-profile prompt keep
 * working unchanged.
 */

export const MAX_PREFERRED_CITIES = 5;

function titleCase(value) {
  return value
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
}

export function normalizeCity(value) {
  const cleaned = String(value || '').replace(/\s+/g, ' ').trim();
  return cleaned ? titleCase(cleaned) : '';
}

export function parseCities(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(',');
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const city = normalizeCity(raw);
    const key = city.toLowerCase();
    if (city && !seen.has(key)) {
      seen.add(key);
      out.push(city);
    }
  }
  return out;
}

export function joinCities(cities) {
  return parseCities(cities).join(', ');
}

/** True when the property's location text mentions any of the given cities. */
export function matchesAnyCity(property, cities) {
  const list = parseCities(cities);
  if (list.length === 0) return false;
  const hay = `${property?.locality || ''} ${property?.district || ''} ${property?.state || ''} ${property?.city || ''}`.toLowerCase();
  return list.some((c) => hay.includes(c.toLowerCase()));
}
