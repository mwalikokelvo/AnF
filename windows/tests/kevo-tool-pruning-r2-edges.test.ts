// Edge tests for prompt pruning round 2 (#401): score floor, core-first order,
// compact schemas. (Grok, Test Writer, Dec 13 evening)
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  KEVO_ACTIONS, KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, getOpenAITools, selectKevoTools,
} from '../src/workspace/jarvis/voice/kevo-actions';

const CORE = ['help', 'whats_playing', 'recall_facts'];

describe('prompt pruning round 2 edges', () => {
  it('compact schemas never strip descriptions from the registry itself', () => {
    const before = JSON.stringify(KEVO_ACTIONS.map((a) => a.parameters));
    getOpenAITools();
    selectKevoTools('set a timer for ten minutes');
    assert.equal(JSON.stringify(KEVO_ACTIONS.map((a) => a.parameters)), before);
    const optionalDescribed = KEVO_ACTIONS.some((a) =>
      Object.entries(a.parameters.properties).some(([n, p]) => !(a.parameters.required ?? []).includes(n) && p.description));
    assert.ok(optionalDescribed, 'registry should still carry optional-parameter descriptions');
  });

  it('optional enums and the required list survive compaction', () => {
    let enums = 0;
    for (const tool of getOpenAITools()) {
      const action = KEVO_ACTIONS.find((a) => a.name === tool.function.name)!;
      assert.deepEqual(tool.function.parameters.required, action.parameters.required, tool.function.name);
      for (const [name, param] of Object.entries(action.parameters.properties)) {
        if (param.enum) {
          assert.deepEqual(tool.function.parameters.properties[name].enum, param.enum, `${action.name}.${name}`);
          enums++;
        }
      }
    }
    assert.ok(enums > 0, 'expected at least one enum parameter in the registry');
  });

  it('named tool lists keep the caller order and drop unknown names', () => {
    assert.deepEqual(getOpenAITools(['nope', 'timer_set', 'help']).map((t) => t.function.name), ['timer_set', 'help']);
    assert.deepEqual(getOpenAITools([]), []);
  });

  it('a follow-up keeps the earlier tool above the floor through history', () => {
    const timer = selectKevoTools('make it twenty', [
      { role: 'user', text: 'set a timer for ten minutes' },
      { role: 'assistant', text: 'Timer set for ten minutes.' },
    ]);
    assert.ok(timer.names.includes('timer_set'), timer.names.join(','));
    const dice = selectKevoTools('and another one', [{ role: 'user', text: 'roll a dice' }]);
    assert.ok(dice.names.includes('roll_dice'), dice.names.join(','));
  });

  it('a request that matches nothing sends only the core tools (the broad retry widens it)', () => {
    const sel = selectKevoTools('hmm');
    assert.deepEqual(sel.names, CORE);
    assert.equal(sel.topScore, 0);
    assert.equal(selectKevoTools('hmm', [], KEVO_TOOL_LIMIT_BROAD).names.length, KEVO_TOOL_LIMIT_BROAD);
  });

  it('the floor applies only to the narrow limit; any wider limit fills up', () => {
    const q = 'how much battery do I have left';
    assert.ok(selectKevoTools(q).names.length < KEVO_TOOL_LIMIT);
    assert.equal(selectKevoTools(q, [], 20).names.length, 20);
    // A limit below the core size keeps core tools in their fixed order.
    assert.deepEqual(selectKevoTools(q, [], 2).names, CORE.slice(0, 2));
  });

  it('narrow sets stay within the limit, core first, no duplicates, tools match names', () => {
    for (const q of ['cancel my timer', 'remove milk from the shopping list', 'pause the stopwatch',
      'stop the alarm', 'mark buy bread as done', 'play some Rhumba and shuffle it']) {
      const sel = selectKevoTools(q);
      assert.ok(sel.names.length <= KEVO_TOOL_LIMIT, q);
      assert.equal(new Set(sel.names).size, sel.names.length, q);
      assert.deepEqual(sel.names.slice(0, 3), CORE, q);
      assert.deepEqual(sel.tools.map((t) => t.function.name), sel.names, q);
      assert.equal(sel.rankedNames.length, KEVO_ACTIONS.length, q);
    }
  });
});
