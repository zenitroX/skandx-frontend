import test from 'node:test';
import assert from 'node:assert/strict';
import { formatIndianNumber } from './formatIndianNumber.js';

test('returns em-dash for null, undefined, and NaN', () => {
  assert.equal(formatIndianNumber(null), '—');
  assert.equal(formatIndianNumber(undefined), '—');
  assert.equal(formatIndianNumber(Number.NaN), '—');
});

test('formats counts in Indian grouping notation', () => {
  assert.equal(formatIndianNumber(125000), '1,25,000');
  assert.equal(formatIndianNumber(1000), '1,000');
  assert.equal(formatIndianNumber(42), '42');
});

test('formats currency in Crores and Lakhs with Indian grouping', () => {
  assert.equal(formatIndianNumber(731158000000, { currency: true }), '₹ 73,115.8 Cr');
  assert.equal(formatIndianNumber(14500000, { currency: true }), '₹ 1.5 Cr');
  assert.equal(formatIndianNumber(7800000, { currency: true }), '₹ 78 L');
  assert.equal(formatIndianNumber(85000, { currency: true }), '₹ 85,000');
});
