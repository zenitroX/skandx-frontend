import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formatMapPin, parseMapPin } from './mapPin.js';
import { buildAdminPropertyChanges } from './adminPropertyPayload.js';

const spot = { latitude: 13.05, longitude: 80.2121 };

test('reads what Google Maps copies and its links', () => {
  for (const text of [
    '13.05, 80.2121',
    ' 13.05,80.2121 ',
    '13.05 80.2121',
    'https://www.google.com/maps/search/?api=1&query=13.05%2C80.2121',
    'https://maps.google.com/maps?q=13.05,80.2121&z=17',
    'https://www.google.com/maps/@13.05,80.2121,17z',
  ]) {
    assert.deepEqual(parseMapPin(text), spot, text);
  }
});

test('takes the pin in a place link, not the centre of the view', () => {
  assert.deepEqual(
    parseMapPin('https://www.google.com/maps/place/X/@13.9,80.9,15z/data=!8m2!3d13.05!4d80.2121'),
    spot,
  );
});

test('tells an empty box apart from unreadable text', () => {
  assert.equal(parseMapPin(''), null);
  assert.equal(parseMapPin(undefined), null);
  for (const text of ['T Nagar', 'https://maps.app.goo.gl/abc123', '95, 80', '0, 0', '13.05']) {
    assert.equal(parseMapPin(text), undefined, text);
  }
});

test('formats a stored pin for the box', () => {
  assert.equal(formatMapPin(13.05, 80.2121), '13.05, 80.2121');
  assert.equal(formatMapPin(null, undefined), '');
});

test('sends a changed pin, removes a cleared one and leaves an untouched one alone', () => {
  assert.deepEqual(buildAdminPropertyChanges({ mapPin: '' }, { mapPin: '13.05, 80.2121' }), spot);
  assert.deepEqual(buildAdminPropertyChanges({ mapPin: '13.05, 80.2121' }, { mapPin: '' }), {
    latitude: null,
    longitude: null,
  });
  assert.deepEqual(buildAdminPropertyChanges({ mapPin: '13.05, 80.2121' }, { mapPin: '13.05, 80.2121' }), {});
  assert.deepEqual(buildAdminPropertyChanges({ mapPin: '' }, { mapPin: 'nowhere' }), {});
});
