import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCities, joinCities, matchesAnyCity, normalizeCity } from './cities.js';

test('parses legacy single city and comma lists, de-duplicating case-insensitively', () => {
  assert.deepEqual(parseCities('tiruvannamalai'), ['Tiruvannamalai']);
  assert.deepEqual(parseCities(' chennai,  Chennai ,madurai,, '), ['Chennai', 'Madurai']);
  assert.deepEqual(parseCities(''), []);
  assert.deepEqual(parseCities(null), []);
});

test('joins arrays into the stored string form', () => {
  assert.equal(joinCities(['chennai', 'new delhi', 'CHENNAI']), 'Chennai, New Delhi');
  assert.equal(joinCities([]), '');
});

test('normalizes spacing and hyphenated names', () => {
  assert.equal(normalizeCity('  navi   mumbai '), 'Navi Mumbai');
  assert.equal(normalizeCity('kanchi-puram'), 'Kanchi-Puram');
});

test('matches a property against any preferred city', () => {
  const p = { locality: 'Anna Nagar, Chennai, Tamil Nadu', district: 'Chennai' };
  assert.equal(matchesAnyCity(p, 'Madurai, Chennai'), true);
  assert.equal(matchesAnyCity(p, 'Madurai'), false);
  assert.equal(matchesAnyCity(p, ''), false);
});
