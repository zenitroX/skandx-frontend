/**
 * Site settings: business data the website shows (contact numbers, fee, filter
 * options...). The source of truth is the Supabase `site_settings` table
 * (backend/migrations/015_site_settings_and_listing_defaults.sql).
 *
 * DEFAULT_SITE_SETTINGS mirrors that migration's seed rows and is used only
 * until Supabase answers, or if it can't be reached. Change values in
 * Supabase, not here.
 */

export const DEFAULT_SITE_SETTINGS = Object.freeze({
  contact: {
    hotline_display: '1800 - 202 - SKANDX',
    hotline_tel: '18002027526',
    whatsapp_number: '919176011223',
    whatsapp_message: 'Hello Skandaxis Advisory Desk, I would like assistance with an auction listing.',
    support_email: 'auctions@skandx.in',
    office_address: '7th Floor, Tidel Park, Rajiv Gandhi Salai, Taramani, Chennai – 600113, Tamil Nadu',
  },
  service_fee_pct: 5,
  bidding_portals: ['e-Bikray', 'IBAPI', 'MSTC', 'C1 India'],
  asset_groups: [
    { id: 'residential', label: 'Residential', categories: ['FLAT_APARTMENT', 'HOUSE_VILLA'] },
    { id: 'commercial', label: 'Commercial', categories: ['COMMERCIAL'] },
    { id: 'land', label: 'Land / Plots', categories: ['LAND_PLOT', 'AGRICULTURAL'] },
    { id: 'industrial', label: 'Industrial', categories: ['INDUSTRIAL'] },
  ],
  budget_ranges: [
    { id: 'under-10l', label: 'Under ₹10 L', min: 0, max: 1000000 },
    { id: '10l-25l', label: '₹10 L – ₹25 L', min: 1000000, max: 2500000 },
    { id: '25l-50l', label: '₹25 L – ₹50 L', min: 2500000, max: 5000000 },
    { id: '50l-1cr', label: '₹50 L – ₹1 Cr', min: 5000000, max: 10000000 },
    { id: '1cr-3cr', label: '₹1 Cr – ₹3 Cr', min: 10000000, max: 30000000 },
    { id: 'above-3cr', label: 'Above ₹3 Cr', min: 30000000, max: null },
  ],
  preferred_cities: [
    'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Tirunelveli', 'Vellore',
    'Tiruvannamalai', 'Erode', 'Tiruppur', 'Thanjavur', 'Kanchipuram', 'Chengalpattu', 'Puducherry',
    'Bengaluru', 'Hyderabad', 'Mumbai', 'Pune', 'New Delhi', 'Kolkata', 'Kochi', 'Thiruvananthapuram',
  ],
  process_steps: [
    { title: 'Inquire', desc: 'Connect with our advisory desk for notice summary.' },
    { title: 'Verify', desc: 'Review 8-point title, EC, and municipal due diligence.' },
    { title: 'Inspect', desc: 'Schedule an accompanied site visit with ground staff.' },
    { title: 'Bid on official portal', desc: "Deposit EMD and bid on the bank's official e-auction portal." },
  ],
  assistance_options: [
    { value: 'General Auction Guidance', label: 'General Auction Guidance', paid: false },
    { value: 'Physical Property Inspection', label: 'Physical Property Inspection', paid: true },
    { value: 'Document Review', label: 'Document Review Coordination', paid: true },
    { value: 'Legal Coordination', label: 'Legal Consultation Coordination', paid: true },
    { value: 'Auction Guidance', label: 'Auction Participation Guidance', paid: true },
    { value: 'Complete Buyer Assistance', label: 'Complete Buyer Assistance', paid: true },
  ],
  // Optional photo per city slug, e.g. { "chennai": "https://..." }.
  city_images: {},
});

const isPlainObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/**
 * Merge `site_settings` rows ([{ key, value }]) over the defaults.
 * Unknown keys are ignored; a row whose value has the wrong shape is ignored
 * so a bad edit in Supabase can't break the page.
 */
export function mergeSiteSettings(rows) {
  const out = { ...DEFAULT_SITE_SETTINGS };
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    const key = row?.key;
    if (!key || !(key in DEFAULT_SITE_SETTINGS)) continue;
    const fallback = DEFAULT_SITE_SETTINGS[key];
    const value = row.value;
    if (Array.isArray(fallback)) {
      if (Array.isArray(value) && value.length > 0) out[key] = value;
    } else if (isPlainObject(fallback)) {
      if (isPlainObject(value)) out[key] = { ...fallback, ...value };
    } else if (typeof fallback === 'number') {
      const n = Number(value);
      if (Number.isFinite(n)) out[key] = n;
    } else if (value != null) {
      out[key] = value;
    }
  }
  return out;
}

export function telHref(contact) {
  const digits = String(contact?.hotline_tel || '').replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : null;
}

export function whatsappHref(contact, message) {
  const number = String(contact?.whatsapp_number || '').replace(/\D/g, '');
  if (!number) return null;
  const text = message ?? contact?.whatsapp_message ?? '';
  return `https://api.whatsapp.com/send?phone=${number}${text ? `&text=${encodeURIComponent(text)}` : ''}`;
}

export function mailtoHref(contact) {
  return contact?.support_email ? `mailto:${contact.support_email}` : null;
}

/** "e-Bikray / IBAPI / MSTC" */
export function portalsLabel(portals, sep = ' / ') {
  return (Array.isArray(portals) ? portals : []).filter(Boolean).join(sep);
}

/** URL value for a budget range, e.g. "2500000-5000000" (open-ended max → "30000000-"). */
export function budgetRangeValue(range) {
  if (!range) return '';
  return `${range.min ?? 0}-${range.max ?? ''}`;
}

/** Parse "min-max" back into numbers; missing max means no upper limit. */
export function parseBudgetValue(value) {
  if (!value || !String(value).includes('-')) return null;
  const [minStr, maxStr] = String(value).split('-');
  const min = Number(minStr);
  const max = maxStr === '' ? null : Number(maxStr);
  if (!Number.isFinite(min)) return null;
  return { min, max: Number.isFinite(max) && max > 0 ? max : null };
}

/**
 * Fill {hotline}, {email}, {address}, {portals} and {fee} placeholders in page copy
 * (src/content/*.js) with the current site settings.
 */
export function fillSettingsTokens(text, settings) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  const s = settings || DEFAULT_SITE_SETTINGS;
  const tokens = {
    hotline: s.contact?.hotline_display || '',
    email: s.contact?.support_email || '',
    address: s.contact?.office_address || '',
    portals: portalsLabel(s.bidding_portals, ', '),
    fee: `${s.service_fee_pct}%`,
  };
  return text.replace(/\{(hotline|email|address|portals|fee)\}/g, (_, k) => tokens[k]);
}
