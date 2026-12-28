import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saleNoticeHref } from './saleNotice.js';

test('the sale notice opens only for web addresses', () => {
  assert.equal(saleNoticeHref('https://bank.example/notice.pdf'), 'https://bank.example/notice.pdf');
  assert.equal(saleNoticeHref('http://bank.example/notice.pdf'), 'http://bank.example/notice.pdf');
  assert.equal(saleNoticeHref('javascript:alert(1)'), null);
  assert.equal(saleNoticeHref('data:text/html,<p>hi</p>'), null);
  assert.equal(saleNoticeHref(''), null);
  assert.equal(saleNoticeHref(undefined), null);
});
