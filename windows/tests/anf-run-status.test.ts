/**
 * HUD live session status: the honest line, and the endings a late
 * return can never overwrite. (DOM/timer wiring is in jarvis-hud.ts;
 * device proof stays UNVERIFIED until the user's laptop shows it.)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAnFRunStatus, formatAnFElapsed, anfRunEnding, formatAnFRunStatus } from '../src/workspace/jarvis/anf-run-status';
import { runAnFToolLoop } from '../src/workspace/jarvis/voice/anf-tool-loop';

describe('elapsed time', () => {
  it('shows measured seconds, minutes and hours, never negative', () => {
    assert.equal(formatAnFElapsed(0), '0s');
    assert.equal(formatAnFElapsed(9_900), '9s');
    assert.equal(formatAnFElapsed(130_000), '2m 10s');
    assert.equal(formatAnFElapsed(3_720_000), '1h 02m');
    assert.equal(formatAnFElapsed(-500), '0s');
  });
});

describe('the status line', () => {
  it('is empty at rest and a plain command claims no model', () => {
    const bus = createAnFRunStatus();
    assert.equal(formatAnFRunStatus(bus.get(), 0), '');
    bus.start(1_000);
    assert.equal(formatAnFRunStatus(bus.get(), 4_000), 'Working · 3s');
  });

  it('names the model, the real attempt budget and later model calls', () => {
    const bus = createAnFRunStatus();
    bus.start(0);
    bus.update({ phase: 'thinking', model: 'Qwen3.5 4B', modelCalls: 1, attempt: 1, attempts: 3 });
    assert.equal(formatAnFRunStatus(bus.get(), 130_000), 'Thinking · 2m 10s · Qwen3.5 4B (local) · attempt 1/3');
    bus.update({ modelCalls: 2, attempt: 2 });
    assert.match(formatAnFRunStatus(bus.get(), 130_000), /attempt 2\/3 · model call 2/);
  });

  it('shows the tool running now and the bounded round, then the last tool while thinking', () => {
    const bus = createAnFRunStatus();
    bus.start(0);
    bus.update({ phase: 'thinking', model: 'Qwen3.5 4B', modelCalls: 1, attempt: 1, attempts: 3 });
    bus.update({ round: 2, maxRounds: 3 });
    bus.update({ phase: 'tool', tool: 'search_notes' });
    assert.equal(formatAnFRunStatus(bus.get(), 130_000), 'Running search_notes · 2m 10s · round 2/3');
    bus.update({ phase: 'thinking', tool: undefined, modelCalls: 3 });
    assert.equal(formatAnFRunStatus(bus.get(), 140_000),
      'Thinking · 2m 20s · Qwen3.5 4B (local) · round 2/3 · model call 3 · last tool search_notes');
  });

  it('never shows a percentage or an estimate in any phase', () => {
    const bus = createAnFRunStatus();
    const lines: string[] = [];
    bus.start(0); lines.push(formatAnFRunStatus(bus.get(), 60_000));
    bus.update({ phase: 'thinking', model: 'Qwen3.5 4B', modelCalls: 2, round: 1, maxRounds: 3 });
    lines.push(formatAnFRunStatus(bus.get(), 60_000));
    bus.finish('done', 134_000); lines.push(formatAnFRunStatus(bus.get(), 999_000));
    for (const line of lines) assert.doesNotMatch(line, /%|about|remaining|eta/i);
    assert.equal(lines[2], 'Done in 2m 14s · 2 model calls'); // frozen at the real end, not still counting
  });
});

describe('endings', () => {
  it('cancel wins: a late done or update cannot resurrect the run', () => {
    const bus = createAnFRunStatus();
    bus.start(0);
    bus.update({ phase: 'thinking', model: 'Qwen3.5 4B', modelCalls: 1 });
    bus.finish('cancelled', 12_000);
    bus.update({ phase: 'tool', tool: 'search_notes' });
    bus.finish('done', 90_000);
    assert.equal(formatAnFRunStatus(bus.get(), 90_000), 'Cancelled after 12s');
  });

  it('an error says so, and the next request starts clean', () => {
    const bus = createAnFRunStatus();
    bus.start(0);
    bus.update({ phase: 'tool', tool: 'search_notes', round: 1, maxRounds: 3, modelCalls: 2 });
    bus.finish('error', 12_000);
    assert.equal(formatAnFRunStatus(bus.get(), 12_000), 'Stopped with an error after 12s');
    bus.start(20_000);
    assert.equal(formatAnFRunStatus(bus.get(), 21_000), 'Working · 1s');
  });

  it('subscribers hear every change and can leave', () => {
    const bus = createAnFRunStatus();
    const seen: string[] = [];
    const off = bus.subscribe((s) => seen.push(s.phase));
    bus.start(0);
    bus.update({ phase: 'thinking' });
    off();
    bus.finish('done', 1_000);
    assert.deepEqual(seen, ['idle', 'working', 'thinking']);
  });
});

describe('the bounded loop reports its real rounds', () => {
  it('calls onRound once per round that runs, with the budget', async () => {
    const rounds: string[] = [];
    let asks = 0;
    const result = await runAnFToolLoop({
      firstCalls: [{ name: 'search_notes', arguments: { q: 'a' } }],
      onRound: (round, max) => rounds.push(`${round}/${max}`),
      execute: async (call) => ({ actionName: call.name, speechReply: 'found it', status: 'success', verified: true }),
      ask: async () => (++asks === 1
        ? { tool_calls: [{ name: 'search_notes', arguments: { q: 'b' } }] }
        : { text: 'the answer' }),
    });
    assert.equal(result.verdict, 'answered');
    assert.deepEqual(rounds, ['1/3', '2/3']);
  });
});

describe('review fixes: retries, model failure, untrusted tool names', () => {
  it('model calls accumulate across retries and subrequests, never reset', () => {
    const bus = createAnFRunStatus();
    bus.start(0);
    bus.modelCalled({ phase: 'thinking', model: 'Qwen3.5 4B' });
    bus.modelCalled({ phase: 'thinking', model: 'Qwen3.5 4B' }); // stuck-answer retry
    bus.modelCalled({ phase: 'thinking' }); // compound subrequest
    bus.finish('done', 30_000);
    assert.equal(formatAnFRunStatus(bus.get(), 30_000), 'Done in 30s · 3 model calls');
    bus.modelCalled({ phase: 'thinking' }); // ended: ignored
    assert.equal(bus.get().modelCalls, 3);
  });

  it('a model-failed synthesis is an error ending even when tools succeeded', () => {
    assert.equal(anfRunEnding('success', 'MODEL_FAILED'), 'error');
    assert.equal(anfRunEnding('failure'), 'error');
    assert.equal(anfRunEnding('success', 'TIME_CAPPED'), 'done'); // real results returned
    assert.equal(anfRunEnding('success'), 'done');
  });

  it('a model-emitted tool name is one short plain line', () => {
    const bus = createAnFRunStatus();
    bus.start(0);
    bus.update({ phase: 'tool', tool: `<img onerror=x>${'a'.repeat(200)}` });
    const line = formatAnFRunStatus(bus.get(), 1_000);
    assert.doesNotMatch(line, /[<>=]/);
    assert.ok(line.length < 110, line);
  });
});
