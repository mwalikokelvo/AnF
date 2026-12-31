import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  CRISIS_SIGNPOST, FEELING_PROMPTS, RESET_DISCLAIMER, RESET_STEPS,
  RESET_TOTAL_SECONDS, addEntry, cleanEntry, crisisWording,
  entryHasCrisisWording, parseHistory, resetReceipt, resetStreak, stepAt,
} from '../../shared/domain/one-minute-reset';

test('honesty: not therapy, crisis signpost with 988 + helpline finder', () => {
  assert.match(RESET_DISCLAIMER, /NOT therapy/);
  assert.match(RESET_DISCLAIMER, /does not diagnose or treat/);
  assert.match(CRISIS_SIGNPOST, /988/);
  assert.match(CRISIS_SIGNPOST, /findahelpline\.com/);
  assert.match(CRISIS_SIGNPOST, /local emergency/);
});

test('ritual is exactly 60s, five steps, original wording', () => {
  assert.equal(RESET_TOTAL_SECONDS, 60);
  assert.equal(RESET_STEPS.length, 5);
  assert.deepEqual(RESET_STEPS.map((s) => s.seconds), [10, 15, 15, 12, 8]);
  const all = JSON.stringify(RESET_STEPS) + JSON.stringify(FEELING_PROMPTS);
  for (const copied of ['64 years', 'become what you think',
    'feed your mind trash', 'whole story', 'live there', 'Save this'])
    assert.ok(!all.toLowerCase().includes(copied.toLowerCase()), copied);
  assert.equal(FEELING_PROMPTS.length, 7);
});

test('stepAt boundaries and invalid input', () => {
  assert.equal(stepAt(0).step?.id, 'arrive');
  assert.equal(stepAt(9.9).remainingInStep, 1);
  assert.equal(stepAt(10).step?.id, 'name');
  assert.equal(stepAt(25).step?.id, 'inputs');
  assert.equal(stepAt(40).step?.id, 'action');
  assert.equal(stepAt(52).step?.id, 'close');
  assert.equal(stepAt(59.5).done, false);
  assert.equal(stepAt(60).done, true);
  assert.equal(stepAt(600).done, true);
  assert.throws(() => stepAt(-1));
  assert.throws(() => stepAt(NaN));
});

test('cleanEntry caps, trims, rejects unknown feeling', () => {
  const e = cleanEntry({feeling: 'anger', feelingNote: '  crossed  ',
    reminder: 'x'.repeat(500)}, '2026-12-28T15:40:00Z');
  assert.equal(e.feeling, 'anger');
  assert.equal(e.feelingNote, 'crossed');
  assert.equal(e.reminder.length, 200);
  // @ts-expect-error hostile input
  assert.equal(cleanEntry({feeling: 'diagnosed'}, '').feeling, '');
});

test('crisis wording guard: hits phrases, spares ordinary text', () => {
  assert.equal(crisisWording('sometimes I want to die'), true);
  assert.equal(crisisWording('I could kill myself'), true);
  assert.equal(crisisWording('tired, want to sleep early'), false);
  for (const phrase of ["I don't want to live", 'wish I was dead',
    'I want to end it', 'self-harm', 'cut myself', 'killing myself',
    'end my own life', 'take my life', 'kill  myself', 'kill-myself'])
    assert.equal(crisisWording(phrase), true, phrase);
  assert.equal(resetStreak([], 'garbage'), 0);
  assert.equal(cleanEntry(null, '').feeling, '');
  assert.equal(crisisWording(''), false);
  const e = cleanEntry({feelingNote: 'better off dead'}, '2026-12-28');
  assert.equal(entryHasCrisisWording(e), true);
  assert.match(resetReceipt(e), /988/);
});

test('receipt carries disclaimer, fields, kept reminder', () => {
  const e = cleanEntry({feeling: 'anxiety', feelingNote: 'exam rehearsal',
    inputSwap: 'walk instead of feed', tinyAction: 'two pages',
    presentSentence: 'here, breathing', reminder: 'one hour at a time'},
    '2026-12-28T15:40:00Z');
  const r = resetReceipt(e);
  assert.match(r, /NOT therapy/);
  assert.match(r, /Feeling: Anxiety — exam rehearsal/);
  assert.match(r, /Kept reminder: one hour at a time/);
  assert.ok(!r.includes('988'));
  const unnamed = cleanEntry({feelingNote: 'heavy morning'}, '2026-12-28');
  assert.match(resetReceipt(unnamed), /not named — heavy morning/);
});

test('history parse survives garbage, caps at 200, reminder kept', () => {
  assert.deepEqual(parseHistory(null), {entries: [], reminder: ''});
  assert.deepEqual(parseHistory('not json'), {entries: [], reminder: ''});
  assert.deepEqual(parseHistory('[1,2]'), {entries: [], reminder: ''});
  let h = parseHistory('{"entries":"nope","reminder":42}');
  assert.deepEqual(h, {entries: [], reminder: ''});
  for (let i = 0; i < 205; i++)
    h = addEntry(h, cleanEntry({reminder: i === 204 ? 'keep me' : ''},
      '2026-12-28'));
  assert.equal(h.entries.length, 200);
  assert.equal(h.reminder, 'keep me');
});

test('streak counts consecutive days, no guilt on gaps', () => {
  const days = ['2026-12-26', '2026-12-27', '2026-12-28'];
  assert.equal(resetStreak(days, '2026-12-28'), 3);
  assert.equal(resetStreak(days, '2026-12-29'), 3);
  assert.equal(resetStreak(days, '2026-12-31'), 0);
  assert.equal(resetStreak([], '2026-12-28'), 0);
  assert.equal(resetStreak(['garbage', '2026-12-28'], '2026-12-28'), 1);
});
