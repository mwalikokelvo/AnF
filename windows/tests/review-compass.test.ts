import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyReview, CompassSession, compassToMarkdown, validateGoalTree, goalTreeLines,
} from '../src/workspace/review-compass.js';
import { parseLocalWorkLog, workLogToMarkdown } from '../src/workspace/brag-document.js';
import { parseGoalLines } from '../src/workspace/review-panel.js';

describe('weekly review wins-first', () => {
  test('wins section precedes lessons and misses regardless of input order', () => {
    const md = buildWeeklyReview({ weekLabel: '2026-W52', misses: ['late'], wins: ['shipped it'], lessons: ['sleep'] });
    assert.ok(md.indexOf('## Wins first') < md.indexOf('## Lessons'));
    assert.ok(md.indexOf('## Lessons') < md.indexOf('## Misses'));
    assert.ok(md.indexOf('shipped it') < md.indexOf('late'));
  });
  test('empty wins prompts for one small win, never opens with misses', () => {
    const md = buildWeeklyReview({ weekLabel: 'x', misses: ['bad week'] });
    assert.match(md, /name one small thing/);
    assert.ok(md.indexOf('Wins first') < md.indexOf('bad week'));
  });
});

describe('quarterly compass anti-anchoring', () => {
  const fresh = { faith: 7, study: 8, health: 5, people: 6, work: 9, money: 4 };
  test('previous scores are sealed until fresh scores submitted', () => {
    const s = new CompassSession({ faith: 3, study: 3, health: 3, people: 3, work: 3, money: 3 });
    assert.equal(s.sealed, true);
    assert.equal(s.previousScores(), null);
    const rows = s.submitFresh(fresh);
    assert.equal(s.sealed, false);
    assert.equal(rows.find((r) => r.area.id === 'faith')?.delta, 4);
    assert.match(compassToMarkdown('2026-Q4', rows), /Scored fresh before last quarter/);
  });
  test('incomplete or out-of-range fresh scores keep the seal', () => {
    const s = new CompassSession({ faith: 3 });
    assert.throws(() => s.submitFresh({ faith: 7 }), /before revealing/);
    assert.throws(() => s.submitFresh({ ...fresh, money: 11 }), /1–10/);
    assert.equal(s.previousScores(), null);
  });
  test('first scoring has no previous or delta', () => {
    const rows = new CompassSession().submitFresh(fresh);
    assert.ok(rows.every((r) => r.previous === null && r.delta === null));
  });
});

describe('goal hierarchy annual-monthly-weekly', () => {
  const good = parseGoalLines([
    'annual 2027 | Grow in reading',
    'monthly 2027-03 | Finish one book | Grow in reading',
    'weekly 2027-W10 | Read 20 pages | Finish one book',
  ].join('\n'));
  test('valid tree passes and renders nested', () => {
    assert.deepEqual(validateGoalTree(good), []);
    assert.match(goalTreeLines(good).join('\n'), / {4}- \[weekly 2027-W10\]/);
  });
  test('weekly directly under annual is rejected', () => {
    const bad = parseGoalLines('annual 2027 | A\nweekly 2027-W10 | W | A');
    assert.match(validateGoalTree(bad).join(' '), /not monthly/);
  });
  test('orphan, annual-with-parent, wrong period, out-of-parent period rejected', () => {
    assert.match(validateGoalTree([{ id: '1', title: 'M', level: 'monthly', period: '2027-03' }]).join(' '), /needs a annual parent/);
    assert.match(validateGoalTree([
      { id: '1', title: 'A', level: 'annual', period: '2027', parentId: '1' },
    ]).join(' '), /must not have a parent/);
    assert.match(validateGoalTree([
      { id: '1', title: 'A', level: 'annual', period: '2027-03' },
    ]).join(' '), /does not match its level/);
    assert.match(validateGoalTree([
      { id: '1', title: 'A', level: 'annual', period: '2027' },
      { id: '2', title: 'M', level: 'monthly', period: '2028-01', parentId: '1' },
    ]).join(' '), /outside its annual parent/);
    assert.match(validateGoalTree([
      { id: '1', title: 'A', level: 'annual', period: '2027' },
      { id: '2', title: 'M', level: 'monthly', period: '2027-03', parentId: '1' },
      { id: '3', title: 'W', level: 'weekly', period: '2027-W14', parentId: '2', weekStart: '2027-04-05' },
    ]).join(' '), /outside its monthly parent/);
  });
});

describe('brag/work log from local git/PR data, least privilege', () => {
  test('parses git log lines, extracts PR, dedupes squash + merge', () => {
    const paste = [
      '2026-12-23 37055f99 feat(wake): wake ladder core (#485)',
      '2026-12-23 12c157ec Merge pull request #484 from owner/branch',
      '2026-12-22 abc1234 fix: thing (#484)',
    ].join('\n');
    const { entries, droppedSecrets } = parseLocalWorkLog(paste, 'AnF');
    assert.equal(droppedSecrets, 0);
    assert.equal(entries.length, 2); // #484 once
    assert.equal(entries[0].pr, 485);
    assert.match(workLogToMarkdown(entries, 'Dec'), /no token, nothing uploaded/);
  });
  test('parses local PR JSON export without any fetch', () => {
    const { entries } = parseLocalWorkLog(
      JSON.stringify([{ number: 9, title: 'Ship it', mergedAt: '2026-12-20T10:00:00Z' }]), 'AnFBooks');
    assert.deepEqual(entries.map((e) => [e.pr, e.date]), [[9, '2026-12-20']]);
  });
  test('credential-looking lines are dropped, never kept in output', () => {
    const token = 'ghp_' + 'A'.repeat(36);
    const { entries, droppedSecrets } = parseLocalWorkLog(
      `2026-12-23 abc1234 feat: ok\n2026-12-23 def5678 chore: ${token}`, 'AnF');
    assert.equal(droppedSecrets, 1);
    assert.equal(entries.length, 1);
    assert.ok(!workLogToMarkdown(entries, 'x').includes(token));
  });
  test('empty paste says how to produce local data', () => {
    assert.match(workLogToMarkdown([], 'x'), /git log/);
  });
});
