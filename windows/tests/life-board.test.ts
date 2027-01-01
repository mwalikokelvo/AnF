import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  areaBalance, checkedOn, emptyLifeBoard, energyLine, energyStats,
  parseLifeBoard, serializeLifeBoard, slotForHour, todayStats,
  toggleCheck, weekHabitCounts, weekRate, weeksLeftInYear, yearNumbers, yearWeeks,
} from '../../shared/domain/life-board.ts';

// Life Board: every number computed from the user's own local entries.
// Seeded state below is test data only — the shipped board starts empty.

const seeded = () => {
  const s = emptyLifeBoard();
  s.vision = 'A steadier year.';
  s.habits = [
    { id: 'read', label: 'Read 10 pages', area: 'Mind', created: '2026-01-01' },
    { id: 'walk', label: 'Walk', area: 'Health', created: '2026-01-01' },
  ];
  // Week of Mon 2026-12-28 .. Sun 2027-01-03; "today" Wed 2026-12-30.
  s.checks = {
    '2026-12-28': { read: true, walk: true },
    '2026-12-29': { read: true },
    '2026-12-30': { read: true, walk: true },
    '2025-06-01': { read: true },
  };
  s.tasks = [
    { id: 't1', text: 'Call', slot: 'morning', area: 'People', date: '2026-12-30', done: true },
    { id: 't2', text: 'Write', slot: 'evening', area: 'Creative', date: '2026-12-30', done: false },
    { id: 't3', text: 'Old', slot: 'morning', area: 'Home', date: '2026-12-20', done: false },
  ];
  s.goals = [
    { id: 'g1', text: 'Books finished', area: 'Mind', target: 12, progress: 12, year: 2026 },
    { id: 'g2', text: 'Savings', area: 'Money', target: 100, progress: 40, year: 2026 },
  ];
  s.energy = { '2026-12-28': 80, '2026-12-29': 65, '2026-12-30': 95, '2025-01-01': 10 };
  s.journal = { '2026-12-30': 'Good day.', '2026-12-29': 'Tired.' };
  return s;
};

test('empty board computes honest zeros, never sample figures', () => {
  const s = emptyLifeBoard();
  assert.deepEqual(todayStats(s, '2026-12-30'),
    { habitsDone: 0, habitsTotal: 0, tasksDone: 0, tasksTotal: 0, openTasks: 0 });
  assert.equal(weekRate(s, '2026-12-30'), null);
  assert.equal(energyStats(s, '2026-12-30').today, null);
  assert.ok(areaBalance(s, '2026-12-30').every((b) => b.percent === null));
  assert.equal(yearNumbers(s, '2026-12-30').bestHabit, null);
});

test('today, week rate and open tasks come from checks', () => {
  const s = seeded();
  assert.deepEqual(todayStats(s, '2026-12-30'),
    { habitsDone: 2, habitsTotal: 2, tasksDone: 1, tasksTotal: 2, openTasks: 2 });
  // 5 checks over 2 habits x 3 elapsed days = 83%.
  assert.equal(weekRate(s, '2026-12-30'), 83);
  assert.equal(toggleCheck(s, '2026-12-30', 'walk'), false);
  assert.equal(checkedOn(s, '2026-12-30', 'walk'), false);
  assert.equal(toggleCheck(s, '2026-12-30', 'walk'), true);
});

test('energy stats: today, week/year average, best day, good days', () => {
  const e = energyStats(seeded(), '2026-12-30');
  assert.equal(e.today, 95);
  assert.equal(e.weekAverage, 80);
  assert.equal(e.yearAverage, 80);
  assert.equal(e.bestDay, '2026-12-30');
  assert.equal(e.goodDays, 2);
  assert.match(energyLine(95), /Full tank/);
  assert.match(energyLine(10), /Rest/);
});

test('balance prefers goal progress, falls back to habit checks', () => {
  const balance = areaBalance(seeded(), '2026-12-30');
  const byArea = Object.fromEntries(balance.map((b) => [b.area, b]));
  assert.equal(byArea.Mind.percent, 100);
  assert.equal(byArea.Money.percent, 40);
  assert.ok(byArea.Health.percent !== null && byArea.Health.percent > 0);
  assert.equal(byArea.Faith.percent, null);
});

test('year numbers count only this year', () => {
  const n = yearNumbers(seeded(), '2026-12-30');
  assert.equal(n.tasksDone, 1);
  assert.equal(n.goalsReached, 1);
  assert.equal(n.habitChecks, 5);
  assert.equal(n.journalDays, 2);
  assert.equal(n.goodEnergyDays, 2);
  assert.equal(n.bestHabit, 'Read 10 pages · 3');
});

test('year weeks grid and weeks left', () => {
  const weeks = yearWeeks(seeded(), '2026-12-30');
  assert.ok(weeks.length === 52 || weeks.length === 53);
  assert.ok(weeks.some((w) => w !== null));
  assert.equal(weeksLeftInYear('2026-12-30'), 1);
  assert.equal(slotForHour(9), 'morning');
  assert.equal(slotForHour(13), 'afternoon');
  assert.equal(slotForHour(20), 'evening');
});

test('parse drops malformed data and round-trips clean state', () => {
  assert.deepEqual(parseLifeBoard('not json'), emptyLifeBoard());
  assert.deepEqual(parseLifeBoard(null), emptyLifeBoard());
  const dirty = parseLifeBoard(JSON.stringify({
    vision: 42,
    habits: [{ id: 'x', label: 'Ok', area: 'Nope' }, { label: 'no id' }],
    checks: { '2026-12-30': { x: true, y: 'yes' }, bad: { x: true } },
    energy: { '2026-12-30': 250 },
    journal: { '2026-12-30': '  kept  ' },
  }));
  assert.equal(dirty.vision, '');
  assert.deepEqual(dirty.habits, [{ id: 'x', label: 'Ok', area: 'Home', created: '1970-01-01' }]);
  assert.deepEqual(dirty.checks, { '2026-12-30': { x: true } });
  assert.equal(dirty.energy['2026-12-30'], 100);
  assert.equal(dirty.journal['2026-12-30'], 'kept');
  assert.deepEqual(parseLifeBoard(serializeLifeBoard(seeded())), seeded());
});

test('panel is wired decluttered with folded secondary sections', () => {
  const dashboard = readFileSync(
    new URL('../src/workspace/dashboard.ts', import.meta.url), 'utf8');
  const panel = readFileSync(
    new URL('../src/workspace/life-board-panel.ts', import.meta.url), 'utf8');
  const css = readFileSync(
    new URL('../src/workspace/dashboard.css', import.meta.url), 'utf8');
  const at = dashboard.indexOf('createLifeBoardPanel(a.notify)');
  assert.ok(at > dashboard.indexOf("deskGroup('Day & tools'") &&
    at < dashboard.indexOf("deskGroup('Safety & privacy'"),
    'life board sits first in Day & tools, not duplicating Home habits/tasks');
  for (const fold of ['This week', 'Goals of the year', 'Life balance',
    'in numbers', 'Journal'])
    assert.ok(panel.includes(fold), `missing folded section ${fold}`);
  assert.ok(panel.includes("localStorage.setItem(KEY"),
    'check-offs must persist on device');
  assert.ok(css.includes('.life-board-summary') &&
    css.includes('min-height:48px'), 'fold summaries keep 48px targets');
});

test('invalid and future entries never corrupt stats', () => {
  const s = seeded();
  s.checks['2026-02-31'] = { read: true };
  s.energy['2026-13-01'] = 100;
  s.energy['2027-01-03'] = 100;
  const parsed = parseLifeBoard(serializeLifeBoard(s));
  assert.equal(parsed.checks['2026-02-31'], undefined);
  assert.equal(parsed.energy['2026-13-01'], undefined);
  // Future checks this week must not push the rate past 100.
  const f = seeded();
  f.checks['2027-01-01'] = { read: true, walk: true };
  f.checks['2027-01-02'] = { read: true, walk: true };
  f.checks['2027-01-03'] = { read: true, walk: true };
  assert.ok((weekRate(f, '2026-12-30') ?? 999) <= 100);
  assert.equal(energyStats(f, '2026-12-30').bestDay, '2026-12-30');
});

test('new habit is scored from its creation day, goals are year-scoped', () => {
  const s = emptyLifeBoard();
  s.habits = [{ id: 'new', label: 'New', area: 'Health', created: '2026-12-30' }];
  s.checks = { '2026-12-30': { new: true } };
  assert.equal(weekRate(s, '2026-12-30'), 100);
  assert.equal(areaBalance(s, '2026-12-30')
    .find((b) => b.area === 'Health')?.percent, 100);
  s.goals = [{ id: 'old', text: 'Old', area: 'Mind', target: 1, progress: 1, year: 2025 }];
  assert.equal(yearNumbers(s, '2026-12-30').goalsReached, 0);
  assert.equal(areaBalance(s, '2026-12-30')
    .find((b) => b.area === 'Mind')?.percent, null);
});

test('week grid and year weeks exclude future and pre-creation days', () => {
  const s = emptyLifeBoard();
  s.habits = [{ id: 'h', label: 'H', area: 'Health', created: '2026-12-30' }];
  s.checks = { '2026-12-28': { h: true }, '2026-12-30': { h: true },
    '2027-01-01': { h: true } };
  s.energy = { '2026-12-30': 50, '2026-12-31': 100 };
  assert.equal(weekHabitCounts(s, '2026-12-30').get('h'), 1);
  const cells = yearWeeks(s, '2026-12-30').filter((v) => v !== null);
  assert.deepEqual(cells, [50]);
  s.checks['2026-12-29'] = { gone: true };
  assert.equal(yearNumbers(s, '2026-12-30').habitChecks, 1);
});
