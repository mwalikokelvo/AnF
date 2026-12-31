import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STUDY_TOPICS, SPRINT_10, dayReceipt, todayLine, type SprintState } from '../../shared/domain/study-sprint.js';

test('resilience and values practices work without nonexistent tools', () => {
  const resilience = STUDY_TOPICS.find(topic => topic.id === 'stoicism')!;
  const values = STUDY_TOPICS.find(topic => topic.id === 'values')!;
  assert.doesNotMatch(resilience.practice, /sorter below/);
  assert.match(resilience.practice, /On paper, make two columns/);
  assert.match(resilience.practice, /not up to me/);
  assert.doesNotMatch(values.practice, /values below/);
  assert.match(values.practice, /honesty, rest, learning/);
});
test('a receipt describes self-marked progress without claiming study proof', () => {
  const state: SprintState = {plan: 10, startedOn: '2000-01-01', doneDays: [1], notes: {}};
  const receipt = dayReceipt(state, SPRINT_10[0], '');
  assert.doesNotMatch(receipt, /days proven/);
  assert.match(receipt, /1\/10 days marked done by you/);
  assert.match(receipt, /Device progress may still be pending/);
  assert.match(receipt, /practice is not independently verified/);
  assert.deepEqual(state.doneDays, [1]);
});
test('panel labels self-marked activity rather than proof', () => {
  const source = readFileSync(new URL('../src/workspace/study-sprint-panel.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /days proven|proven and saved|save proof to today/);
  assert.match(source, /days marked done/);
  assert.match(source, /save receipt to today/);
  assert.match(source, /All days are marked done\. Practice is not independently verified/);
});

test('completed sprint does not promise a proof page', () => {
  const state: SprintState = {plan: 10, startedOn: '2000-01-01', doneDays: SPRINT_10.map(day => day.day), notes: {}};
  const line = todayLine(state);
  assert.doesNotMatch(line, /proof page is in your log/);
  assert.match(line, /all days are marked done/);
  assert.match(line, /practice is not independently verified/);
});
test('receipt errors name the receipt, not proof of practice', () => {
  const source = readFileSync(new URL('../../shared/domain/study-sprint.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /proof receipt could not be saved|proof was saved to today's log/);
  assert.match(source, /the receipt could not be saved/);
  assert.match(source, /receipt was saved to today's log/);
});
