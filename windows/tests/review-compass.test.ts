import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyReview, CompassSession, compassToMarkdown, validateGoalTree, goalTreeLines,
  isoWeekMonday, compassBaseline, recordCompassScores,
} from '../src/workspace/review-compass.js';
import { parseLocalWorkLog, workLogToMarkdown } from '../src/workspace/brag-document.js';
import { parseGoalLines, parseGoalLinesChecked } from '../src/workspace/review-panel.js';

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

describe('Codex P2 regressions (#492 review)', () => {
  test('same-quarter re-score never replaces the previous-quarter baseline', () => {
    let store = recordCompassScores({}, '2026-Q3', { faith: 2 });
    store = recordCompassScores(store, '2026-Q4', { faith: 7 });
    assert.deepEqual(compassBaseline(store, '2026-Q4'), { faith: 2 });
    store = recordCompassScores(store, '2026-Q4', { faith: 7 }); // reload + resubmit
    assert.deepEqual(compassBaseline(store, '2026-Q4'), { faith: 2 });
    assert.deepEqual(compassBaseline(store, '2027-Q1'), { faith: 7 });
  });
  test('weekly containment derived from ISO week, no weekStart needed', () => {
    assert.equal(isoWeekMonday('2027-W10'), '2027-03-08');
    const bad = parseGoalLines('annual 2027 | A\nmonthly 2027-03 | M | A\nweekly 2027-W50 | W | M');
    assert.match(validateGoalTree(bad).join(' '), /outside its monthly parent/);
  });
  test('malformed goal lines are reported, not silently dropped', () => {
    const { goals, errors } = parseGoalLinesChecked('annual 2027 | A\nweeky 2027-W10 | W | A\nmonthly 2027-03');
    assert.equal(goals.length, 1);
    assert.equal(errors.length, 2);
    assert.match(errors[0], /Line 2/);
  });
  test('Anthropic-style and other credential formats are dropped', () => {
    const paste = [
      '2026-12-23 abc1234 feat: ok',
      '2026-12-23 def5678 chore: sk-ant-api03-' + 'A'.repeat(40),
      '2026-12-23 aaa1111 chore: AIza' + 'B'.repeat(35),
    ].join('\n');
    const { entries, droppedSecrets } = parseLocalWorkLog(paste, 'AnF');
    assert.equal(droppedSecrets, 2);
    assert.equal(entries.length, 1);
  });
});

describe('dated compass and strict goal truth', () => {
  test('skipped quarters and undated history never become last quarter', () => {
    const store = recordCompassScores({}, '2026-Q3', { faith: 2 });
    assert.deepEqual(compassBaseline(store, '2027-Q1'), {});
    const rows = new CompassSession().submitFresh({faith:7, study:7, health:7, people:7, work:7, money:7});
    const md = compassToMarkdown('2027-Q1', rows, true);
    assert.match(md, /Older undated scores/);
    assert.match(md, /no previous-quarter score/);
    assert.doesNotMatch(md, /first scoring|was .*\/10/);
  });
  test('real ISO weeks and start dates at year boundary', () => {
    assert.equal(isoWeekMonday('2027-W53'), null);
    assert.equal(isoWeekMonday('2026-W53'), '2026-12-28');
    assert.equal(isoWeekMonday('2020-W01'), '2019-12-30');
    const good = parseGoalLines('annual 2019 | A\nmonthly 2019-12 | M | A\nweekly 2020-W01 | W | M');
    assert.deepEqual(validateGoalTree(good), []);
    const impossible = parseGoalLines('annual 2028 | A\nmonthly 2028-01 | M | A\nweekly 2027-W53 | W | M');
    assert.match(validateGoalTree(impossible).join(' '), /not a real ISO week/);
    const wrong = parseGoalLines('annual 2027 | A\nmonthly 2027-03 | M | A\nweekly 2027-W50 | W | M');
    wrong[2].weekStart = '2027-03-08';
    assert.match(validateGoalTree(wrong).join(' '), /does not match/);
  });
  test('extra fields and head tokens are reported on the correct lines', () => {
    const {goals, errors} = parseGoalLinesChecked('annual 2027 | A\n\nannual 2027 extra | B\nannual 2027 | C | | extra');
    assert.equal(goals.length, 1);
    assert.match(errors[0], /Line 3/);
    assert.match(errors[1], /Line 4/);
  });
});
