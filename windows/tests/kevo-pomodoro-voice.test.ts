import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PomodoroSession } from '../src/workspace/pomodoro';
import {
  parsePomodoroRequest,
  startPomodoroVoice,
  getPomodoroVoiceStatus,
  extendPomodoroVoice,
  pausePomodoroVoice,
  resumePomodoroVoice,
  cancelPomodoroVoice,
} from '../src/workspace/jarvis/voice/kevo-pomodoro';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo pomodoro voice wiring', () => {
  // Every start() arms a real 1-second interval in the shared engine
  // session; cancel it so the test process can exit.
  afterEach(() => {
    cancelPomodoroVoice();
  });

  it('parses start, status, extend, pause, resume and cancel phrasing', () => {
    assert.deepEqual(parsePomodoroRequest('start a pomodoro'), {
      action: 'start', minutes: 25, label: undefined, mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('start a pomodoro for 25 minutes'), {
      action: 'start', minutes: 25, label: undefined, mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('start a 10 minute focus'), {
      action: 'start', minutes: 10, label: undefined, mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('focus for 25 minutes'), {
      action: 'start', minutes: 25, label: undefined, mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('start a pomodoro for 25 minutes to write the report'), {
      action: 'start', minutes: 25, label: 'write the report', mode: 'focus',
    });
    assert.deepEqual(parsePomodoroRequest('take a break'), {
      action: 'start', minutes: 5, mode: 'short-break',
    });
    assert.deepEqual(parsePomodoroRequest('start a long break for 15 minutes'), {
      action: 'start', minutes: 15, mode: 'long-break',
    });
    assert.deepEqual(parsePomodoroRequest('pomodoro status'), { action: 'status' });
    assert.deepEqual(parsePomodoroRequest('how much time is left on the pomodoro'), { action: 'status' });
    assert.deepEqual(parsePomodoroRequest('extend my pomodoro by 5 minutes'), { action: 'extend', minutes: 5 });
    assert.deepEqual(parsePomodoroRequest('add 10 minutes to my focus timer'), { action: 'extend', minutes: 10 });
    assert.deepEqual(parsePomodoroRequest('pause the pomodoro'), { action: 'pause' });
    assert.deepEqual(parsePomodoroRequest('resume the focus timer'), { action: 'resume' });
    assert.deepEqual(parsePomodoroRequest('cancel the pomodoro'), { action: 'cancel' });
    assert.deepEqual(parsePomodoroRequest('stop the focus timer'), { action: 'cancel' });
  });

  it('does not steal the generic countdown timer or questions', () => {
    assert.equal(parsePomodoroRequest('set a timer for 25 minutes'), null);
    assert.equal(parsePomodoroRequest('how does a pomodoro work'), null);
    assert.equal(parsePomodoroRequest('what is a pomodoro'), null);
  });

  it('extends the real engine session', () => {
    const pomo = new PomodoroSession({ focusMinutes: 25 });
    pomo.start();
    pomo.tick();
    pomo.tick();
    assert.equal(pomo.extend(5), true);
    const status = pomo.getStatus();
    assert.equal(status.remaining, 25 * 60 - 2 + 5 * 60);
    assert.equal(status.total, 30 * 60);
    assert.equal(pomo.extend(0), false);
    pomo.pause();
    assert.equal(pomo.extend(5), true);
    pomo.pause();
    pomo.reset();
    assert.equal(pomo.extend(5), false);
  });

  it('runs a start / status / extend / pause / resume / cancel round trip', () => {
    assert.match(getPomodoroVoiceStatus(), /No pomodoro is running/);
    assert.match(startPomodoroVoice(25), /Pomodoro started: 25 minutes of focus/);
    assert.match(startPomodoroVoice(25), /already running/);
    assert.match(getPomodoroVoiceStatus(), /25 minutes? left/);
    assert.match(extendPomodoroVoice(5), /Added 5 minutes/);
    assert.match(getPomodoroVoiceStatus(), /30 minutes? left/);
    assert.match(pausePomodoroVoice(), /paused with/);
    assert.match(resumePomodoroVoice(), /resumed/);
    assert.match(cancelPomodoroVoice(), /cancelled/);
    assert.match(getPomodoroVoiceStatus(), /No pomodoro is running/);
    assert.match(extendPomodoroVoice(5), /No pomodoro is running to extend/);
    assert.match(cancelPomodoroVoice(), /No pomodoro is running/);
  });

  it('starts a break on request', () => {
    assert.match(startPomodoroVoice(5, undefined, 'short-break'), /Short break started: 5 minutes/);
    assert.match(getPomodoroVoiceStatus(), /short break timer has/);
  });

  it('status names the interval that just finished, not the next one', async () => {
    // Focus completes -> the engine already switched mode to the break,
    // but the status must say the focus finished.
    startPomodoroVoice(1 / 60, undefined, 'focus', () => {});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(getPomodoroVoiceStatus(), 'focus finished, sir. 1 focus session completed so far.');
    cancelPomodoroVoice();

    // Short break completes -> the engine switched back to focus, but
    // the status must say the short break finished. (Fresh session, so
    // no focus count suffix.)
    startPomodoroVoice(1 / 60, undefined, 'short-break', () => {});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(getPomodoroVoiceStatus(), 'short break finished, sir.');
    cancelPomodoroVoice();

    // Long break completes -> the label must be "long break".
    startPomodoroVoice(1 / 60, undefined, 'long-break', () => {});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(getPomodoroVoiceStatus(), 'long break finished, sir.');
  });

  it('announces when a focus interval completes', async () => {
    const announced: string[] = [];
    // 1/60 of a minute is one second: the engine ticks once and completes.
    startPomodoroVoice(1 / 60, undefined, 'focus', (msg) => announced.push(msg));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(announced.length, 1);
    assert.match(announced[0], /Focus complete/);
  });

  it('executes pomodoro actions via executeKevoAction', async () => {
    assert.ok(getActionByName('pomodoro_start'));
    assert.ok(getActionByName('pomodoro_status'));
    assert.ok(getActionByName('pomodoro_extend'));
    assert.ok(getActionByName('pomodoro_cancel'));

    const startRes = await executeKevoAction('pomodoro_start', { minutes: 25 }, {} as any);
    assert.equal(startRes.handled, true);
    assert.match(startRes.speechReply, /Pomodoro started: 25 minutes of focus/);

    const statusRes = await executeKevoAction('pomodoro_status', {}, {} as any);
    assert.equal(statusRes.handled, true);
    assert.match(statusRes.speechReply, /25 minutes? left/);

    const extendRes = await executeKevoAction('pomodoro_extend', { minutes: 5 }, {} as any);
    assert.equal(extendRes.handled, true);
    assert.match(extendRes.speechReply, /Added 5 minutes/);

    const cancelRes = await executeKevoAction('pomodoro_cancel', {}, {} as any);
    assert.equal(cancelRes.handled, true);
    assert.match(cancelRes.speechReply, /cancelled/);
  });

  it('handles voice instructions via JarvisVoiceAgent', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} } as any);

    const startVoice = await agent.processVoiceInput('start a pomodoro for 25 minutes');
    assert.equal(startVoice.handled, true);
    assert.equal(startVoice.actionName, 'pomodoro_start');
    assert.match(startVoice.speechReply, /Pomodoro started: 25 minutes of focus/);

    // "start a focus timer" names a timer but is a Pomodoro request, not a countdown.
    const focusVoice = await agent.processVoiceInput('cancel the pomodoro');
    assert.equal(focusVoice.actionName, 'pomodoro_cancel');
    const focusStart = await agent.processVoiceInput('start a focus timer for 10 minutes');
    assert.equal(focusStart.actionName, 'pomodoro_start');
    assert.match(focusStart.speechReply, /10 minutes of focus/);

    const statusVoice = await agent.processVoiceInput('pomodoro status');
    assert.equal(statusVoice.actionName, 'pomodoro_status');
    assert.match(statusVoice.speechReply, /10 minutes? left/);

    const extendVoice = await agent.processVoiceInput('extend my pomodoro by 5 minutes');
    assert.equal(extendVoice.actionName, 'pomodoro_extend');
    assert.match(extendVoice.speechReply, /Added 5 minutes/);

    const cancelVoice = await agent.processVoiceInput('cancel the pomodoro');
    assert.equal(cancelVoice.actionName, 'pomodoro_cancel');
    assert.match(cancelVoice.speechReply, /cancelled/);

    // The generic countdown timer is untouched by the Pomodoro wiring.
    const timerVoice = await agent.processVoiceInput('set a timer for 5 minutes');
    assert.notEqual(timerVoice.actionName, 'pomodoro_start');
  });
});
