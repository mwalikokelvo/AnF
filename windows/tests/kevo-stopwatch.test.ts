import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startStopwatch,
  pauseStopwatch,
  stopStopwatch,
  resetStopwatch,
  lapStopwatch,
  stopwatchStatus,
  getStopwatchState,
  formatMs,
} from '../src/workspace/jarvis/voice/kevo-stopwatch';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo stopwatch', () => {
  beforeEach(() => {
    resetStopwatch();
  });

  it('formats elapsed milliseconds as m:ss.mmm', () => {
    assert.equal(formatMs(0), '0:00.000');
    assert.equal(formatMs(999), '0:00.999');
    assert.equal(formatMs(61_500), '1:01.500');
    assert.equal(formatMs(3_661_000), '61:01.000');
  });

  it('starts, pauses, resumes and resets with real elapsed time', async () => {
    assert.match(stopwatchStatus(), /paused at 0:00\.000/);
    assert.match(startStopwatch(), /started/);
    assert.match(startStopwatch(), /already running/);
    assert.match(stopwatchStatus(), /running at 0:00\./);
    assert.equal(getStopwatchState().running, true);

    await new Promise((r) => setTimeout(r, 25));
    const paused = pauseStopwatch();
    assert.match(paused, /paused at 0:00\.0/);
    const elapsed = getStopwatchState().accumulatedMs;
    assert.ok(elapsed >= 20, `expected at least 20ms elapsed, got ${elapsed}`);
    // Pausing again is a no-op report, not a second accumulation.
    assert.match(pauseStopwatch(), /not running/);
    assert.equal(getStopwatchState().accumulatedMs, elapsed);

    assert.match(startStopwatch(), /resumed/);
    await new Promise((r) => setTimeout(r, 15));
    assert.match(stopStopwatch(), /stopped at 0:00\.0/);
    assert.ok(getStopwatchState().accumulatedMs >= elapsed + 10);
    assert.match(stopStopwatch(), /not running/);

    assert.match(resetStopwatch(), /reset/);
    assert.deepEqual(getStopwatchState(), { running: false, startedAt: null, accumulatedMs: 0, laps: [] });
  });

  it('records laps only while running', async () => {
    assert.match(lapStopwatch(), /Start the stopwatch first/);
    startStopwatch();
    await new Promise((r) => setTimeout(r, 12));
    assert.match(lapStopwatch(), /Lap 1: 0:00\.0/);
    assert.match(lapStopwatch(), /Lap 2: 0:00\.0/);
    assert.equal(getStopwatchState().laps.length, 2);
    assert.match(stopwatchStatus(), /2 laps/);
  });

  it('executes stopwatch actions via executeKevoAction', async () => {
    for (const name of ['start_stopwatch', 'stop_stopwatch', 'pause_stopwatch', 'reset_stopwatch', 'lap_stopwatch', 'stopwatch_status']) {
      assert.ok(getActionByName(name), `missing action ${name}`);
    }

    const startRes = await executeKevoAction('start_stopwatch', {}, {} as any);
    assert.equal(startRes.handled, true);
    assert.match(startRes.speechReply, /started/);

    const statusRes = await executeKevoAction('stopwatch_status', {}, {} as any);
    assert.match(statusRes.speechReply, /running/);

    const lapRes = await executeKevoAction('lap_stopwatch', {}, {} as any);
    assert.match(lapRes.speechReply, /Lap 1/);

    const stopRes = await executeKevoAction('stop_stopwatch', {}, {} as any);
    assert.match(stopRes.speechReply, /stopped at/);

    const resetRes = await executeKevoAction('reset_stopwatch', {}, {} as any);
    assert.match(resetRes.speechReply, /reset/);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });

    const startVoice = await agent.processVoiceInput('start the stopwatch');
    assert.equal(startVoice.handled, true);
    assert.equal(startVoice.actionName, 'start_stopwatch');
    assert.match(startVoice.speechReply, /started/);

    const statusVoice = await agent.processVoiceInput('stopwatch status');
    assert.equal(statusVoice.actionName, 'stopwatch_status');
    assert.match(statusVoice.speechReply, /running/);

    const lapVoice = await agent.processVoiceInput('lap');
    assert.equal(lapVoice.actionName, 'lap_stopwatch');
    assert.match(lapVoice.speechReply, /Lap 1/);

    const stopVoice = await agent.processVoiceInput('stop the stopwatch');
    assert.equal(stopVoice.actionName, 'stop_stopwatch');
    assert.match(stopVoice.speechReply, /stopped at/);

    const resetVoice = await agent.processVoiceInput('reset the stopwatch');
    assert.equal(resetVoice.actionName, 'reset_stopwatch');
    assert.match(resetVoice.speechReply, /reset/);

    // The countdown timer is untouched: "set a timer for five minutes" is not a stopwatch.
    const timerVoice = await agent.processVoiceInput('set a timer for five minutes');
    assert.equal(timerVoice.actionName, 'timer_unavailable');
  });
});
