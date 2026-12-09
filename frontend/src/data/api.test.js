import test from 'node:test';
import assert from 'node:assert/strict';
import { mapAuctionItem } from './api.js';
import { safeHttpUrl, formatLocation, formatCleanLocation, formatPossessionLabel } from './propertiesData.js';

test('mapAuctionItem normalizes published property fields and EMD percentage', () => {
  const mapped = mapAuctionItem({
    id: 42,
    property_title: '3 BHK Flat in Velachery',
    bank_name: 'SBI',
    asset_category: 'Commercial Shop',
    village_or_locality: 'Velachery',
    district: 'Chennai',
    state: 'Tamil Nadu',
    reserve_price_inr: 5000000,
    emd_amount_inr: 500000,
    publication_status: 'PUBLISHED',
    area_description: '1250 sq.ft',
  });

  assert.equal(mapped.id, '42');
  assert.equal(mapped.type, 'commercial');
  assert.equal(mapped.verified, true);
  assert.equal(mapped.status, 'PUBLISHED');
  assert.equal(mapped.emdPct, 10);
  assert.equal(mapped.builtUpArea, '1250 sq.ft');
  assert.equal(mapped.locality, 'Velachery, Chennai, Tamil Nadu');
});

test('mapAuctionItem marks unpublished items as unverified without inventing photos or possession', () => {
  const mapped = mapAuctionItem({
    id: 'p-99',
    bank_name: 'Canara Bank',
    review_status: 'PENDING_REVIEW',
  }, 1);

  assert.equal(mapped.verified, false);
  assert.equal(mapped.status, 'PENDING_REVIEW');
  assert.equal(mapped.type, 'residential');
  assert.equal(mapped.images.length, 0);
  assert.equal(mapped.possessionType, null);
  assert.equal(mapped.officer, null);
  assert.equal(mapped.locality, '');
  assert.equal(mapped.featured, false);
});

test('new staff drafts remain in Staff Verification until submitted to admin', () => {
  const draft = { review_status: 'PENDING_STAFF_REVIEW', publication_status: 'PENDING_ADMIN_APPROVAL' };
  assert.equal(mapAuctionItem(draft).status, 'PENDING_STAFF_REVIEW');
  assert.equal(mapAuctionItem(draft).verified, false);
  assert.equal(mapAuctionItem({ ...draft, publication_status: 'PUBLISHED' }).status, 'PUBLISHED');
});

test('safeHttpUrl allows http/https and rejects javascript/data URLs', () => {
  assert.equal(safeHttpUrl('https://example.com/notice.pdf'), 'https://example.com/notice.pdf');
  assert.equal(safeHttpUrl('javascript:alert(1)'), null);
  assert.equal(safeHttpUrl('data:text/html,<script>'), null);
  assert.equal(safeHttpUrl(''), null);
});

test('formatLocation deduplicates comma-separated parts case-insensitively', () => {
  assert.equal(formatLocation('Chennai, chennai, Tamil Nadu'), 'Chennai, Tamil Nadu');
  assert.equal(formatLocation(''), '');
});

test('formatCleanLocation and formatPossessionLabel strip placeholder tokens', () => {
  assert.equal(formatCleanLocation('Kanchipuram, Unknown, Tamil Nadu', 'Tamil Nadu'), 'Kanchipuram, Tamil Nadu');
  assert.equal(formatCleanLocation('Unknown, NA', 'Tamil Nadu'), 'Tamil Nadu');
  assert.equal(formatPossessionLabel('UNKNOWN'), 'As per notice');
  assert.equal(formatPossessionLabel('PHYSICAL'), 'Physical');
});
