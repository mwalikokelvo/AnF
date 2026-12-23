import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkDraft, checkReference, integrityReceipt, longestSharedRun, splitSentences,
} from '../src/workspace/writing-integrity.js';

const DRAFT = [
  'Research shows that 80% of readers remember stories better than lists.',
  'Many people often find things very hard in general.',
  'Reading aloud improved recall by 12% in the trial (Okafor, 2021).',
  '“The harbour lantern shone over the water every single night of the long winter” and nobody wrote down where that came from.',
].join(' ');

describe('writing integrity evidence', () => {
  test('uncited claim, vague claim, and uncited quote are flagged per sentence', () => {
    const r = checkDraft(DRAFT);
    const kinds = r.flags.map((f) => `${f.sentence}:${f.kind}`);
    assert.ok(kinds.includes('1:uncited-claim'), kinds.join(','));
    assert.ok(kinds.includes('2:vague-claim'), kinds.join(','));
    assert.ok(kinds.includes('4:uncited-quote'), kinds.join(','));
    assert.ok(!r.flags.some((f) => f.sentence === 3), 'cited claim is not flagged');
    for (const f of r.flags) {
      assert.ok(f.evidence.length > 10, 'every flag carries its sentence');
      assert.ok(['low', 'medium'].includes(f.confidence));
    }
  });

  test('citation in the next sentence covers the claim', () => {
    const r = checkDraft('Recall rose by 12% in the trial. The result is reported in full (Okafor, 2021).');
    assert.ok(!r.flags.some((f) => f.kind === 'uncited-claim'));
  });

  test('phrase repeated word-for-word from own notes is flagged with the run', () => {
    const notes = 'Reading note: the lantern shone over the harbour every night of winter, keeper unknown.';
    const r = checkDraft('In my essay the lantern shone over the harbour every night of winter again.', notes);
    const flag = r.flags.find((f) => f.kind === 'repeated-phrase');
    assert.ok(flag, JSON.stringify(r.flags));
    assert.match(flag.reason, /lantern shone over the harbour/);
    assert.equal(longestSharedRun('a b c', 'a b c d e f g'), '');
  });

  test('reference format: DOI and arXiv shape, invented-looking ids fail', () => {
    assert.equal(checkReference('Okafor (2021). Recall. doi:10.1234/abcd.2021').ok, true);
    assert.equal(checkReference('doi:10.12/short').ok, false);
    assert.equal(checkReference('arXiv:2401.01234').ok, true);
    assert.equal(checkReference('arXiv:2413.01234').ok, false, 'month 13 does not exist');
    assert.equal(checkReference('arXiv:2401.123').ok, false);
    assert.equal(checkReference('Smith, J. A book with no year').ok, false);
    assert.match(checkReference('doi:10.1234/abcd.2021').reason, /Existence not checked/);
  });

  test('receipt leads with limits, never a score or authorship verdict', () => {
    const md = integrityReceipt(checkDraft(DRAFT, '', 'doi:10.12/nope'), '2026-12-23');
    assert.match(md, /Not proof of anything/);
    assert.match(md, /English cues only/);
    assert.match(md, /reference-format/);
    assert.doesNotMatch(md, /\b(AI-generated|human-written|plagiar|cheat)/i);
    assert.doesNotMatch(md, /\d+\s?%\s*(AI|human)/i);
  });

  test('empty and clean drafts say no-pattern, not proven clean', () => {
    assert.deepEqual(splitSentences(''), []);
    const md = integrityReceipt(checkDraft('The cat sat. It slept.'), '2026-12-23');
    assert.match(md, /not that the draft is proven clean/);
  });
});
