import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAcronymRequest, spokenAcronym } from '../src/workspace/jarvis/voice/kevo-acronym.ts';

test('parseAcronymRequest extracts', () => {
  assert.equal(parseAcronymRequest('what does nasa stand for'), 'nasa');
  assert.equal(parseAcronymRequest('expand url'), 'url');
  assert.equal(parseAcronymRequest('hello'), null);
});

test('spokenAcronym known', () => {
  assert.equal(spokenAcronym('nasa'), 'NASA stands for National Aeronautics and Space Administration.');
});

test('spokenAcronym unknown', () => {
  assert.equal(spokenAcronym('xyz'), 'I do not know what XYZ stands for.');
});
