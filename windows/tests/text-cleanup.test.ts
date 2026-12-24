import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlainText } from '../src/workspace/text-cleanup.js';

const text = '  Ánimo — café!\t \r\n\r\n\r\n\r\n\t  Habari <b>世界</b>  \n\n\nfin\t';
test('off by default is exact identity; empty and mixed line endings survive', () => {
  assert.equal(cleanPlainText(text, false, false), text);
  assert.equal(cleanPlainText('', true, true), '');
  assert.equal(cleanPlainText('a\r\n\r\nb', false, true), 'a\r\n\r\nb');
});
test('trim only removes line-end space and tab, preserves other whitespace, accents and indent', () => {
  assert.equal(cleanPlainText(text, true, false), '  Ánimo — café!\r\n\r\n\r\n\r\n\t  Habari <b>世界</b>\n\n\nfin');
  assert.equal(cleanPlainText('a\u00a0\t\rb ', true, false), 'a\u00a0\rb');
});
test('blank lines only keeps first two newlines and preserves whitespace-bearing lines', () => {
  assert.equal(cleanPlainText(text, false, true), '  Ánimo — café!\t \r\n\r\n\t  Habari <b>世界</b>  \n\nfin\t');
  assert.equal(cleanPlainText('a\n \n\nb', false, true), 'a\n \n\nb');
  assert.equal(cleanPlainText('a\r\r\rb', false, true), 'a\r\rb');
  assert.equal(cleanPlainText('a\r\n\n\rb', false, true), 'a\r\n\nb');
});
test('both options compose without changing words or indentation; idempotent', () => {
  const result = cleanPlainText(text, true, true);
  assert.equal(result, '  Ánimo — café!\r\n\r\n\t  Habari <b>世界</b>\n\nfin');
  assert.equal(cleanPlainText(result, true, true), result);
  assert.equal(cleanPlainText('a\n \n\nb', true, true), 'a\n\nb');
});

test('large runs are handled without recursive backtracking', () => {
  const indent = ' '.repeat(100000);
  assert.equal(cleanPlainText(indent + 'a' + '\n'.repeat(100000) + 'b', true, true), indent + 'a\n\nb');
});
