/**
 * Map pins for the admin edit form: the exact spot of a property, pasted from Google Maps.
 */

const NUMBER = '(-?\\d{1,3}(?:\\.\\d+)?)';

// Tried in order: the pin inside a place link, a ?q= / ?query= / ?ll= link, the map centre in a
// link, then the bare "13.0500, 80.2121" that Google Maps copies.
const PATTERNS = [
  new RegExp(`!3d${NUMBER}!4d${NUMBER}`),
  new RegExp(`[?&](?:q|query|ll)=${NUMBER}(?:,|%2C)\\s*${NUMBER}`, 'i'),
  new RegExp(`@${NUMBER},${NUMBER}`),
  new RegExp(`^${NUMBER}\\s*[, ]\\s*${NUMBER}$`),
];

/**
 * @returns {{latitude: number, longitude: number} | null | undefined} The point, null for an
 *   empty box, or undefined when the text holds no usable point.
 */
export function parseMapPin(text) {
  const value = String(text ?? '').trim();
  if (!value) return null;
  const match = PATTERNS.map((pattern) => value.match(pattern)).find(Boolean);
  if (!match) return undefined;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  // The server rejects these too; 0,0 is an empty form, not a place.
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) return undefined;
  return { latitude, longitude };
}

export function formatMapPin(latitude, longitude) {
  return latitude != null && longitude != null ? `${latitude}, ${longitude}` : '';
}
