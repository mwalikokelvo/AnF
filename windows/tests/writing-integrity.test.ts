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

  test('only standalone citation marker after the claim can cover it', () => {
    const r = checkDraft('Recall rose by 12% in the trial. (Okafor, 2021).');
    assert.ok(!r.flags.some((f) => f.kind === 'uncited-claim'));
    const unrelated = checkDraft('Recall rose by 12% in the trial. An unrelated link is https://example.invalid/contact.');
    assert.ok(unrelated.flags.some((f) => f.kind === 'uncited-claim'));
    const separate = checkDraft('Recall rose by 12% in the trial. A separate finding appears in (Example, 2021).');
    assert.ok(separate.flags.some((f) => f.kind === 'uncited-claim'));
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

  test('malformed explicit IDs do not fall back to a generic year or link', () => {
    for (const ref of ['Example (2021). doi:NOT-AN-ID', 'https://doi.org/not-an-id',
      'https://arxiv.org/abs/2413.00001', 'Example (2021). arXiv:']) {
      assert.equal(checkReference(ref).ok, false, ref);
    }
    assert.equal(checkReference('https://doi.org/10.1234/example').ok, true);
    assert.equal(checkReference('https://arxiv.org/pdf/2401.01234.pdf').ok, true);
    for (const ref of ['doi:10.1234/good; arXiv:NOT-AN-ID',
      'https://doi.org/10.1234/good + https://arxiv.org/abs/2413.00001',
      'doi:10.1234/good; doi:NOT-AN-ID', 'arXiv:2401.01234;doi:invalid',
      'arXiv:hep-th/9901001; arXiv:2413.00001']) {
      const result = checkReference(ref);
      assert.equal(result.ok, false, ref);
      assert.equal(result.unsupported, undefined, ref);
    }
    assert.equal(checkReference('doi:10.1234/good; arXiv:2401.01234').ok, true);
    assert.equal(checkReference('doi: https://doi.org/10.1234/good; arXiv: https://arxiv.org/abs/2401.01234').ok, true);
    assert.equal(checkReference('doi:10.1234/good; arXiv:hep-th/9901001').unsupported, true);
    assert.equal(checkDraft('A sentence.', '', 'doi:10.1234/good; arXiv:NOT-AN-ID').referencesOk.length, 0);

    const legacy = checkReference('arXiv:hep-th/9901001');
    assert.equal(legacy.ok, false);
    assert.equal(legacy.unsupported, true);
    assert.match(legacy.reason, /not an invalid-ID finding/);
    const flag = checkDraft('A sentence.', '', 'arXiv:hep-th/9901001').flags[0];
    assert.equal(flag.confidence, 'low');
    assert.equal(checkDraft('A sentence.', '', 'https://doi.org/not-an-id').referencesOk.length, 0);
  });

  test('broad wording cue does not claim an absent example or judge an unknown rubric', () => {
    const r = checkDraft('Many people at River School build bridges, for example a blue cardboard model.');
    const flag = r.flags.find(f => f.kind === 'vague-claim');
    assert.ok(flag);
    assert.match(flag.reason, /broad wording cue/);
    assert.doesNotMatch(flag.reason, /no number, name, or example|marks this down/);
  });

  test('note index handles many short sentences and still finds a repeated run', () => {
    const draft = 'A B. '.repeat(1000) + 'The lantern shone over the harbour every night of winter.';
    const notes = Array.from({length: 2000}, (_, i) => 'note' + i).join(' ') +
      ' The lantern shone over the harbour every night of winter.';
    const r = checkDraft(draft, notes);
    assert.equal(r.sentences.length, 1001);
    assert.equal(r.flags.filter(f => f.kind === 'repeated-phrase').length, 1);
    assert.match(r.flags.find(f => f.kind === 'repeated-phrase')!.reason, /lantern shone over the harbour/);
  });

  test('receipt leads with limits, never a score or authorship verdict', () => {
    const md = integrityReceipt(checkDraft(DRAFT, '', 'doi:10.12/nope'), '2026-12-23');
    assert.match(md, /Not proof of anything/);
    assert.match(md, /English cues only/);
    assert.match(md, /reference-format/);
    assert.match(md, /Saving copies them to the local daily log/);
    assert.doesNotMatch(md, /\b(AI-generated|human-written|plagiar|cheat)/i);
    assert.doesNotMatch(md, /\d+\s?%\s*(AI|human)/i);
  });

  test('empty and clean drafts say no-pattern, not proven clean', () => {
    assert.deepEqual(splitSentences(''), []);
    const md = integrityReceipt(checkDraft('The cat sat. It slept.'), '2026-12-23');
    assert.match(md, /not that the draft is proven clean/);
  });
});
