/**
 * Tests for Kevo new capabilities: stopwatch, news briefing, how long until.
 * Run with: node --test windows/src/workspace/jarvis/voice/new-features/kevo-new-features.test.js
 * (or adapt to the project's test runner)
 */
const assert = require('node:assert/strict');
const { startStopwatch, pauseStopwatch, resetStopwatch, lapStopwatch, stopwatchStatus, getStopwatchState } = require('./kevo-stopwatch');
const { formatNewsBriefing, newsBriefing } = require('./kevo-news');
const { howLongUntil } = require('./kevo-how-long');

// Stopwatch
resetStopwatch();
assert.match(startStopwatch(), /started/i);
assert.match(stopwatchStatus(), /running/i);
assert.match(pauseStopwatch(), /paused/i);
assert.match(resetStopwatch(), /reset/i);
assert.equal(getStopwatchState().accumulatedMs, 0);

// News
const formatted = formatNewsBriefing([{ title: 'Test headline', source: 'Test' }]);
assert.match(formatted, /Test headline/);
// newsBriefing is async and network-dependent; just check it returns a string
(async () => {
  const briefing = await newsBriefing(1);
  assert.equal(typeof briefing, 'string');
  assert.match(briefing, /headline/i);
})();

// How long until
const christmas = howLongUntil('Christmas', new Date('2026-11-30'));
assert.match(christmas, /day/i);
const past = howLongUntil('2020-01-01', new Date('2026-11-30'));
assert.match(past, /already passed/i);

console.log('All Kevo new feature tests passed.');
