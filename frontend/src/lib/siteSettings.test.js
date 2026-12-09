import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_SETTINGS,
  mergeSiteSettings,
  telHref,
  whatsappHref,
  budgetRangeValue,
  parseBudgetValue,
  portalsLabel,
} from './siteSettings.js';

test('returns defaults when Supabase gives nothing', () => {
  assert.deepEqual(mergeSiteSettings(null), { ...DEFAULT_SITE_SETTINGS });
  assert.deepEqual(mergeSiteSettings([]), { ...DEFAULT_SITE_SETTINGS });
});

test('Supabase rows override defaults; object rows merge field by field', () => {
  const merged = mergeSiteSettings([
    { key: 'contact', value: { hotline_display: '044 1234 5678' } },
    { key: 'service_fee_pct', value: 3 },
    { key: 'bidding_portals', value: ['MSTC'] },
  ]);
  assert.equal(merged.contact.hotline_display, '044 1234 5678');
  assert.equal(merged.contact.support_email, DEFAULT_SITE_SETTINGS.contact.support_email);
  assert.equal(merged.service_fee_pct, 3);
  assert.deepEqual(merged.bidding_portals, ['MSTC']);
});

test('ignores unknown keys and wrongly shaped values', () => {
  const merged = mergeSiteSettings([
    { key: 'hacker', value: 'x' },
    { key: 'budget_ranges', value: 'not-a-list' },
    { key: 'asset_groups', value: [] },
    { key: 'service_fee_pct', value: 'abc' },
    { key: 'contact', value: ['wrong'] },
  ]);
  assert.equal('hacker' in merged, false);
  assert.equal(merged.budget_ranges, DEFAULT_SITE_SETTINGS.budget_ranges);
  assert.equal(merged.asset_groups, DEFAULT_SITE_SETTINGS.asset_groups);
  assert.equal(merged.service_fee_pct, 5);
  assert.equal(merged.contact, DEFAULT_SITE_SETTINGS.contact);
});

test('builds tel and WhatsApp links from settings', () => {
  assert.equal(telHref({ hotline_tel: '1800-202-7526' }), 'tel:18002027526');
  assert.equal(telHref({}), null);
  assert.equal(
    whatsappHref({ whatsapp_number: '+91 91760 11223', whatsapp_message: 'Hi there' }),
    'https://api.whatsapp.com/send?phone=919176011223&text=Hi%20there'
  );
  assert.equal(whatsappHref({}), null);
});

test('budget values round-trip, including open-ended ranges', () => {
  assert.equal(budgetRangeValue({ min: 2500000, max: 5000000 }), '2500000-5000000');
  assert.equal(budgetRangeValue({ min: 30000000, max: null }), '30000000-');
  assert.deepEqual(parseBudgetValue('2500000-5000000'), { min: 2500000, max: 5000000 });
  assert.deepEqual(parseBudgetValue('30000000-'), { min: 30000000, max: null });
  assert.equal(parseBudgetValue('all'), null);
});

test('joins portal names', () => {
  assert.equal(portalsLabel(['e-Bikray', 'IBAPI', 'MSTC']), 'e-Bikray / IBAPI / MSTC');
  assert.equal(portalsLabel(null), '');
});

test('fills placeholders in page copy', async () => {
  const { fillSettingsTokens } = await import('./siteSettings.js');
  assert.equal(
    fillSettingsTokens('Call {hotline} or bid on {portals} ({fee}).', DEFAULT_SITE_SETTINGS),
    'Call 1800 - 202 - SKANDX or bid on e-Bikray, IBAPI, MSTC, C1 India (5%).'
  );
  assert.equal(fillSettingsTokens('No tokens', DEFAULT_SITE_SETTINGS), 'No tokens');
  assert.equal(fillSettingsTokens('{unknown}', DEFAULT_SITE_SETTINGS), '{unknown}');
});
