import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveMark, planGuideStep, replayWalkthrough, type ScreenControl,
} from '../../shared/domain/screen-guide.js';

const controls: ScreenControl[] = [
  { id: 'export', label: 'Export', rect: { x: 10, y: 20, width: 80, height: 32 }, source: 'os' },
  { id: 'export-pdf', label: 'Export as PDF', rect: { x: 10, y: 60, width: 120, height: 32 }, source: 'os' },
  { id: 'send', label: 'Send', rect: { x: 200, y: 20, width: 80, height: 32 }, source: 'os' },
  { id: 'pw', label: 'Password', rect: { x: 10, y: 120, width: 200, height: 32 }, source: 'ocr' },
];

describe('screen ask / point / guide honesty', () => {
  it('marks only the rectangle the source reported, ignoring model coords', () => {
    const mark = resolveMark('Export', controls, { x: 9999, y: 9999 });
    assert.equal(mark.outcome, 'grounded');
    assert.deepEqual(mark.control?.rect, { x: 10, y: 20, width: 80, height: 32 });
  });

  it('refuses rather than guessing when nothing reported matches', () => {
    const mark = resolveMark('Share to drive', controls);
    assert.equal(mark.outcome, 'refused');
    assert.equal(mark.control, null);
    assert.match(mark.spoken, /won't point/);
    const noList = resolveMark('Export', []);
    assert.equal(noList.outcome, 'refused');
    assert.match(noList.spoken, /no list/);
  });

  it('refuses on ambiguity and labels a fuzzy pick best-guess', () => {
    const dup: ScreenControl[] = [
      ...controls,
      { id: 'export-2', label: 'Export', rect: { x: 300, y: 20, width: 80, height: 32 }, source: 'os' },
    ];
    const ambiguous = resolveMark('Export', dup);
    assert.equal(ambiguous.outcome, 'refused');
    assert.equal(ambiguous.candidates.length, 2);
    const fuzzy = resolveMark('export pdf file', controls);
    assert.equal(fuzzy.outcome, 'best-guess');
    assert.match(fuzzy.spoken, /Best guess/);
  });

  it('an empty-label control never fuzzy-matches', () => {
    const blank: ScreenControl[] = [{ id: 'blank', label: '  ', rect: { x: 0, y: 0, width: 10, height: 10 }, source: 'os' }];
    assert.equal(resolveMark('Export', blank).outcome, 'refused');
  });

  it('guide gives one step, consent-gates risky, refuses sensitive', () => {
    const ready = planGuideStep('export this', 'Export', controls);
    assert.equal(ready.state, 'ready');
    assert.equal(ready.mayActWithoutAsking, true);
    const risky = planGuideStep('send this', 'Send', controls);
    assert.equal(risky.state, 'consent-required');
    assert.equal(risky.mayActWithoutAsking, false);
    assert.match(risky.spoken, /Nothing runs until you answer/);
    const sensitive = planGuideStep('sign in', 'Password', controls);
    assert.equal(sensitive.state, 'refused');
    assert.equal(sensitive.control, null);
  });

  it('walkthrough replay verifies model-free and stops honestly', () => {
    const walk = { goal: 'export this', steps: [{ controlId: 'export', label: 'Export' }, { controlId: 'send', label: 'Send' }] };
    const ok = replayWalkthrough(walk, controls);
    assert.equal(ok.stoppedAt, null);
    assert.equal(ok.verified.length, 2);
    const gone = replayWalkthrough(walk, controls.filter((c) => c.id !== 'send'));
    assert.equal(gone.stoppedAt, 1);
    assert.match(gone.spoken, /won't substitute/);
    const sensitive = replayWalkthrough(
      { goal: 'sign in', steps: [{ controlId: 'pw', label: 'Password' }] }, controls,
    );
    assert.equal(sensitive.stoppedAt, 0);
    assert.match(sensitive.spoken, /sensitive/);
  });
});
