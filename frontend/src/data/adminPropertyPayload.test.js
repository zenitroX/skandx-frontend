import test from 'node:test';
import assert from 'node:assert/strict';
import { mapAuctionItem } from './api.js';
import { buildAdminPropertyChanges } from './adminPropertyPayload.js';

const row = {
  id: 'abc-123',
  property_title: 'Flat in Adyar',
  bank_name: 'SBI',
  village_or_locality: 'Adyar',
  district: 'Chennai',
  state: 'Tamil Nadu',
  asset_category: 'FLAT_APARTMENT',
  possession_type: 'SYMBOLIC',
  reserve_price_inr: 5000000,
  emd_amount_inr: 500000,
  bid_increment_inr: 10000,
  auction_date: '2026-12-15T11:00:00+05:30',
  source_pdf_url: 'https://bank.example/notice.pdf',
};

test('unchanged edit sends no field changes, so display fallbacks are not persisted', () => {
  const original = mapAuctionItem(row);
  assert.equal(original.locality, 'Adyar, Chennai, Tamil Nadu');
  assert.equal(original.village, 'Adyar');
  assert.deepEqual(buildAdminPropertyChanges(original, { ...original }), {});
});

test('edited fields are sent under DB column names', () => {
  const original = mapAuctionItem(row);
  const edited = {
    ...original,
    village: 'Besant Nagar',
    address: '12 Beach Road',
    auctionDateIso: '2026-12-20T11:00:00+05:30',
    increment: '25000',
    sourceUrl: 'https://bank.example/new.pdf',
    possessionType: 'PHYSICAL',
    type: 'commercial',
    assetCode: 'Door 12',
    officer: 'R. Kumar',
  };
  assert.deepEqual(buildAdminPropertyChanges(original, edited), {
    village_or_locality: 'Besant Nagar',
    address: '12 Beach Road',
    auction_date: '2026-12-20T11:00:00+05:30',
    bid_increment_inr: 25000,
    source_pdf_url: 'https://bank.example/new.pdf',
    possession_type: 'PHYSICAL',
    asset_category: 'COMMERCIAL',
    patta_or_door_no: 'Door 12',
    authorized_officer_name: 'R. Kumar',
  });
});

test('residential type is not rewritten when unchanged, and lists are compared', () => {
  const original = mapAuctionItem({ ...row, images: ['https://img.example/a.jpg'] });
  const changes = buildAdminPropertyChanges(original, { ...original }, {
    images: ['https://img.example/a.jpg', 'https://img.example/b.jpg'],
    docs: [],
  });
  assert.deepEqual(changes, { images: ['https://img.example/a.jpg', 'https://img.example/b.jpg'] });
});
