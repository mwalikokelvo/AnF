import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderTaskText, type BgTask } from '../../shared/domain/background-agent.js';

test('notification receipts do not claim the notification was displayed or seen', () => {
  const task = {
    title: 'Synthetic receipt fixture', status: 'done', cursor: 0, steps: [],
    spentTokens: 0, budget: {maxTokens: 100, maxMinutes: 5},
    schedule: {kind: 'once'}, clockMode: 'simulated',
    receipts: [
      {at: 0, event: 'step-done', detail: 'notification already shown for this step (idempotent receipt) — not shown again [SIMULATED clock]'},
      {at: 0, event: 'step-done', detail: 'notification shown in-app: "synthetic"'},
      {at: 0, event: 'step-done', detail: 'ordinary local receipt'},
    ],
  } as BgTask;
  const before = JSON.stringify(task);
  const output = renderTaskText(task);
  assert.doesNotMatch(output, /notification already shown|notification shown in-app/);
  assert.equal(output.match(/Notification receipt recorded; whether it was displayed or seen is unverified\./g)?.length, 2);
  assert.match(output, /unverified\. \[SIMULATED clock\]/);
  assert.match(output, /ordinary local receipt/);
  assert.equal(JSON.stringify(task), before);
});
