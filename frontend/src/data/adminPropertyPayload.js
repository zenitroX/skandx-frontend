/**
 * Builds the PATCH /api/admin/properties payload for the admin edit form.
 *
 * Keys are auction_properties column names (see ADMIN_EDITABLE_PROPERTY_FIELDS in
 * skandx-backend/app.py). Only fields the admin actually changed are sent, so the
 * display fallbacks that mapAuctionItem fills in ("Not available", the combined
 * "village, district, state" locality, placeholder gallery images, generated
 * descriptions, the id used as asset code) are never written back to the database.
 */

import { parseMapPin } from './mapPin.js';

const POSSESSION_TYPES = ['PHYSICAL', 'SYMBOLIC', 'UNKNOWN'];

// UI type -> scraper AssetCategory enum (skandx-zenscraper models/auction_schema.py).
// "residential" covers both HOUSE_VILLA and FLAT_APARTMENT; it is only sent when the
// admin changes the type, so an existing FLAT_APARTMENT is not overwritten on save.
export const UI_TYPE_TO_ASSET_CATEGORY = {
  residential: 'HOUSE_VILLA',
  commercial: 'COMMERCIAL',
  land: 'LAND_PLOT',
  industrial: 'INDUSTRIAL',
};

export function normalizePossessionType(value) {
  const upper = String(value ?? '').trim().toUpperCase();
  return POSSESSION_TYPES.includes(upper) ? upper : null;
}

function text(value) {
  return value == null ? '' : String(value).trim();
}

function numberOrNull(value) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function sameList(a, b) {
  const left = Array.isArray(a) ? a : [];
  const right = Array.isArray(b) ? b : [];
  return left.length === right.length && left.every((v, i) => v === right[i]);
}

/**
 * @param {object} original  The mapped property as it was when the edit dialog opened.
 * @param {object} edited    The edit form state.
 * @param {{images?: string[], docs?: string[]}} lists  Parsed image and document lists.
 * @returns {object} Changed fields keyed by DB column name.
 */
export function buildAdminPropertyChanges(original = {}, edited = {}, lists = {}) {
  const out = {};

  // Required/identity text columns: send only a non-empty changed value.
  const requiredText = [
    ['property_title', 'title'],
    ['bank_name', 'bank'],
    ['branch_name', 'branch'],
    ['patta_or_door_no', 'assetCode'],
    ['authorized_officer_name', 'officer'],
    ['contact_phone', 'contact'],
    ['village_or_locality', 'village'],
    ['district', 'district'],
    ['pincode', 'pincode'],
    ['address', 'address'],
    ['built_up_area', 'builtUpArea'],
    ['auction_date', 'auctionDateIso'],
    ['emd_last_date', 'emdLastDate'],
  ];
  for (const [col, key] of requiredText) {
    const next = text(edited[key]);
    if (next && next !== text(original[key])) out[col] = next;
  }

  // Optional text columns: a changed value, including clearing it, is sent.
  const optionalText = [
    ['video_url', 'videoUrl'],
    ['source_pdf_url', 'sourceUrl'],
    ['bidding_portal_url', 'biddingPortalUrl'],
    ['desc', 'desc'],
    ['review_notes', 'reviewNotes'],
  ];
  for (const [col, key] of optionalText) {
    const next = text(edited[key]);
    if (next !== text(original[key])) out[col] = next;
  }

  const numeric = [
    ['reserve_price_inr', 'reserve'],
    ['emd_amount_inr', 'emd'],
    ['bid_increment_inr', 'increment'],
    ['area_sqft', 'area'],
    ['beds', 'beds'],
    ['baths', 'baths'],
  ];
  for (const [col, key] of numeric) {
    const next = numberOrNull(edited[key]);
    if (next != null && next !== numberOrNull(original[key])) out[col] = next;
  }

  if (edited.type && edited.type !== original.type && UI_TYPE_TO_ASSET_CATEGORY[edited.type]) {
    out.asset_category = UI_TYPE_TO_ASSET_CATEGORY[edited.type];
  }

  const nextPossession = normalizePossessionType(edited.possessionType);
  if (nextPossession && nextPossession !== normalizePossessionType(original.possessionType)) {
    out.possession_type = nextPossession;
  }

  if (Array.isArray(lists.images) && !sameList(lists.images, original.images)) {
    out.images = lists.images;
  }
  if (Array.isArray(lists.docs) && !sameList(lists.docs, original.docs)) {
    out.docs = lists.docs;
  }

  // Map pin (stored in raw_extracted_json): sent only when the box changed; clearing it removes it.
  if (text(edited.mapPin) !== text(original.mapPin)) {
    const pin = parseMapPin(edited.mapPin);
    if (pin !== undefined) {
      out.latitude = pin ? pin.latitude : null;
      out.longitude = pin ? pin.longitude : null;
    }
  }

  return out;
}
