import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitPhoneNumber,
  formatPhoneWithCode,
  isValidPhoneNumber,
} from './phone.js';

test('splitPhoneNumber separates known dial codes and preserves fallback on local input', () => {
  assert.deepEqual(splitPhoneNumber('+91 98400 00000'), { iso: 'IN', nationalNumber: '98400 00000' });
  assert.deepEqual(splitPhoneNumber('+971 50 123 4567'), { iso: 'AE', nationalNumber: '50 123 4567' });
  assert.deepEqual(splitPhoneNumber('+44 7700 900077'), { iso: 'GB', nationalNumber: '7700 900077' });
  assert.deepEqual(splitPhoneNumber('9840000000', 'IN'), { iso: 'IN', nationalNumber: '9840000000' });
  assert.deepEqual(splitPhoneNumber('', 'SG'), { iso: 'SG', nationalNumber: '' });
});

test('formatPhoneWithCode returns empty string when national number is blank', () => {
  assert.equal(formatPhoneWithCode('+91', ''), '');
  assert.equal(formatPhoneWithCode('+91', '   '), '');
  assert.equal(formatPhoneWithCode('+971', '50 123 4567'), '+971 50 123 4567');
});

test('isValidPhoneNumber enforces at least 7 national digits', () => {
  assert.equal(isValidPhoneNumber('+91 98400 00000'), true);
  assert.equal(isValidPhoneNumber('+971 50 123 4567'), true);
  assert.equal(isValidPhoneNumber('+971 12345'), false);
  assert.equal(isValidPhoneNumber(''), false);
});
