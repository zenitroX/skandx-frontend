import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteMyAccountApi, mapAuctionItem } from './api.js';
import { safeHttpUrl, formatLocation, formatCleanLocation, formatPossessionLabel, getPublishedLocationOptions } from './propertiesData.js';

test('homepage location options use published states and districts without address fragments', () => {
  const published = { publication_status: 'PUBLISHED', state: 'Tamil Nadu' };
  const properties = [
    mapAuctionItem({ ...published, district: 'Chennai', village_or_locality: 'Saidapet, East Mada Street' }),
    mapAuctionItem({ ...published, district: 'chennai', state: 'Tamil  Nadu' }),
    mapAuctionItem({ ...published, district: 'Unknown' }),
    mapAuctionItem({ ...published, district: 'Street, Ward 2' }),
    mapAuctionItem({ district: 'Salem', publication_status: 'PENDING_ADMIN_APPROVAL' }),
  ];
  assert.deepEqual(getPublishedLocationOptions(properties), ['Chennai', 'Tamil Nadu']);
});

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
  assert.equal(mapped.possessionType, null);
  assert.equal(mapped.officer, null);
  assert.equal(mapped.locality, '');
  assert.equal(mapped.featured, false);
  assert.equal(mapped.images.length, 3);
  assert.deepEqual(mapped.sourceImages, []);
  assert.equal(mapped.hasPlaceholderImages, true);
});

test('mapAuctionItem prefers scraped images column over raw metadata', () => {
  const mapped = mapAuctionItem({
    id: 'p-100',
    images: ['https://cdn.example/a.jpg'],
    raw_extracted_json: { images: ['https://portal.example/orig.jpg'] },
  });
  assert.deepEqual(mapped.images, ['https://cdn.example/a.jpg']);
  assert.deepEqual(mapped.sourceImages, ['https://cdn.example/a.jpg']);
  assert.equal(mapped.hasPlaceholderImages, false);
});

test('new staff drafts remain in Staff Verification until submitted to admin', () => {
  const draft = { review_status: 'PENDING_STAFF_REVIEW', publication_status: 'PENDING_ADMIN_APPROVAL' };
  assert.equal(mapAuctionItem(draft).status, 'PENDING_STAFF_REVIEW');
  assert.equal(mapAuctionItem(draft).verified, false);
  assert.equal(mapAuctionItem({ ...draft, publication_status: 'PUBLISHED' }).status, 'PUBLISHED');
});

test('legacy imports that need manual review stay with staff', () => {
  const draft = { review_status: 'NEEDS_MANUAL_REVIEW', publication_status: 'PENDING_ADMIN_APPROVAL' };
  assert.equal(mapAuctionItem(draft).status, 'NEEDS_MANUAL_REVIEW');
  assert.equal(mapAuctionItem({ ...draft, review_status: 'PENDING_ADMIN_APPROVAL' }).status, 'PENDING_ADMIN_APPROVAL');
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

test('deleting an account calls only the signed-in customer\'s own route, and a refusal is an error', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  const answer = (status, body) => {
    globalThis.fetch = async (url, init) => {
      calls.push([init.method, new URL(url, 'http://site.test').pathname, init.body]);
      return new Response(JSON.stringify(body), { status });
    };
  };
  try {
    answer(200, { status: 'success', agreementsKept: 1 });
    assert.equal((await deleteMyAccountApi()).agreementsKept, 1);
    answer(401, { message: 'Valid customer session required.' });
    await assert.rejects(deleteMyAccountApi(), /Valid customer session required/);
  } finally {
    globalThis.fetch = realFetch;
  }
  // No user id is sent: the server takes it from the session.
  assert.deepEqual(calls, [['DELETE', '/api/v1/me', undefined], ['DELETE', '/api/v1/me', undefined]]);
});
