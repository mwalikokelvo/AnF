import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent, routineRequestName } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { clearSession, getSession } from '../src/workspace/jarvis/voice/kevo-steps';
import { setAlarm } from '../src/workspace/jarvis/voice/kevo-alarm';
import { createReminder, clearReminders } from '../src/workspace/jarvis/voice/jarvis-schedule';
import { cancelSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';
import type { KevoRoutinePlan } from '../src/workspace/jarvis/voice/kevo-routines';

// Kelvin approved, Dec 13 2026 (Grok, Test Writer):
//  - step-by-step stays arithmetic-only; anything else is told plainly that it only does maths steps;
//    a step session ends after 2 minutes idle or as soon as an unrelated command comes in.
//  - goodnight says only tomorrow's first alarm, not the whole alarm list.
//  - routine names have no word limit; a phrase is a routine only when it matches a saved routine name.

const MORNING_BRIEFING: KevoRoutinePlan = {
  name: 'Morning Briefing',
  steps: [
    { action: 'list_reminders', target: '', label: 'Read due reminders' },
    { action: 'play_music', target: '', label: 'Resume ambient audio' },
  ],
  resolvedUtterance: 'Morning briefing',
};

function agent(extra: Record<string, unknown> = {}) {
  return new JarvisVoiceAgent({ switchView: () => {}, announce: () => {}, askAI: async () => 'ai answer', ...extra } as any);
}

describe('step-by-step: arithmetic only, plain reply otherwise', () => {
  it('says plainly that it only does maths steps for a how-to', async () => {
    clearSession();
    const r = await agent().processVoiceInput('Explain step by step how to tie a tie.');
    assert.equal(r.actionName, 'step_by_step');
    assert.match(r.speechReply ?? '', /only do(?:es)? maths steps/i, r.speechReply);
    assert.equal(getSession(), undefined, 'no session is opened');
  });

  it('still shows percentages of an amount, which are maths', async () => {
    clearSession();
    const r = await agent().processVoiceInput('what is 20% of 80 step by step');
    assert.equal(r.actionName, 'step_by_step');
    assert.match(r.speechReply ?? '', /\b16\b/);
    clearSession();
  });

  it('still walks plain arithmetic', async () => {
    clearSession();
    const r = await agent().processVoiceInput('explain step by step 2 + 3 * 4');
    assert.equal(r.actionName, 'step_by_step');
    assert.match(r.speechReply ?? '', /Step 1 of 2/);
    clearSession();
  });
});

describe('step-by-step: the session ends', () => {
  it('ends as soon as an unrelated command comes in', async () => {
    clearSession();
    const a = agent({ nextTrack: () => {}, skipTrack: () => {} });
    assert.equal((await a.processVoiceInput('explain step by step 2 + 3 * 4')).actionName, 'step_by_step');
    assert.ok(getSession());
    const t = await a.processVoiceInput('what time is it');
    assert.equal(t.actionName, 'tell_time', t.speechReply);
    assert.equal(getSession(), undefined, 'the unrelated command ended the session');
    const n = await a.processVoiceInput('next');
    assert.notEqual(n.actionName, 'step_by_step', n.speechReply);
  });

  it('stays open across next, repeat and go back', async () => {
    clearSession();
    const a = agent();
    await a.processVoiceInput('explain step by step 2 + 3 * 4');
    assert.equal((await a.processVoiceInput('next')).actionName, 'step_by_step');
    assert.equal((await a.processVoiceInput('repeat')).actionName, 'step_by_step');
    assert.equal((await a.processVoiceInput('go back')).actionName, 'step_by_step');
    assert.ok(getSession());
    clearSession();
  });

  it('ends after 2 minutes idle', async () => {
    clearSession();
    let clock = 1_000_000;
    const a = agent({ now: () => clock });
    await a.processVoiceInput('explain step by step 2 + 3 * 4');
    clock += 119_000;
    assert.equal((await a.processVoiceInput('next')).actionName, 'step_by_step', 'under 2 minutes it carries on');
    clock += 120_000;
    const late = await a.processVoiceInput('next');
    assert.notEqual(late.actionName, 'step_by_step', late.speechReply);
    assert.equal(getSession(), undefined);
  });

  it('each step word restarts the 2 minutes', async () => {
    clearSession();
    let clock = 5_000_000;
    const a = agent({ now: () => clock });
    await a.processVoiceInput('explain step by step 2 + 3 * 4');
    clock += 90_000;
    await a.processVoiceInput('repeat');
    clock += 90_000;
    assert.equal((await a.processVoiceInput('next')).actionName, 'step_by_step');
    clearSession();
  });
});

describe('goodnight: only tomorrow\'s first alarm', () => {
  beforeEach(async () => { await clearReminders(); });

  async function goodnight(now: Date) {
    try {
      const r = await agent({ now: () => now.getTime(), setMusicVolume: () => 20 }).processVoiceInput('goodnight');
      assert.equal(r.actionName, 'goodnight', r.speechReply);
      return r.speechReply ?? '';
    } finally {
      cancelSleepTimer();
    }
  }

  it('names the earliest alarm tomorrow and not the others', async () => {
    const evening = new Date(2026, 11, 13, 22, 30);
    await setAlarm('8 am', undefined, false, evening);
    await setAlarm('6:30 am', undefined, false, evening);
    await setAlarm('9 pm', undefined, false, evening);
    const said = await goodnight(evening);
    assert.match(said, /6:30\s*AM/i, said);
    assert.doesNotMatch(said, /8:00\s*AM/i, said);
    assert.doesNotMatch(said, /9:00\s*PM/i, said);
    assert.doesNotMatch(said, /You have \d+ alarms?/i, said);
  });

  it('counts a daily alarm that rings tomorrow morning', async () => {
    const evening = new Date(2026, 11, 13, 22, 30);
    await setAlarm('7 am', undefined, true, evening);
    const said = await goodnight(evening);
    assert.match(said, /7:00\s*AM/i, said);
  });

  it('says so when there is no alarm tomorrow, and ignores ordinary reminders', async () => {
    const evening = new Date(2026, 11, 13, 22, 30);
    await createReminder('call Mum', new Date(2026, 11, 14, 9, 0).getTime());
    const said = await goodnight(evening);
    assert.match(said, /no alarm/i, said);
    assert.doesNotMatch(said, /9:00\s*AM/i, said);
  });
});

describe('routines: no word limit, only saved routine names', () => {
  it('accepts a routine name longer than three words', () => {
    assert.equal(routineRequestName('run my morning briefing before work routine'), 'morning briefing before work');
  });

  it('a long phrase that is not a saved routine is not a routine', async () => {
    let asked = '';
    const a = agent({ resolveRoutine: async () => null, askAI: async (q: string) => { asked = q; return 'ai'; } });
    const r = await a.processVoiceInput('tell me about my evening wind down routine');
    assert.notEqual(r.actionName, 'run_routine_unknown');
    assert.notEqual(r.actionName, 'run_routine');
  });

  it('an unsaved routine name goes on to its own handler instead of "I don\'t know a routine"', async () => {
    const a = agent({ resolveRoutine: async () => null });
    const r = await a.processVoiceInput('run my bedtime routine');
    assert.notEqual(r.actionName, 'run_routine_unknown', r.speechReply);
    assert.doesNotMatch(r.speechReply ?? '', /don't know a routine/);
  });

  it('"play Morning Routine" is not a routine even when a routine resolves', async () => {
    const played: string[] = [];
    const a = agent({ resolveRoutine: async () => MORNING_BRIEFING, playMusic: (q?: string) => { played.push(String(q ?? '')); } });
    const r = await a.processVoiceInput('play Morning Routine');
    assert.notEqual(r.actionName, 'run_routine');
  });

  it('still runs a saved routine', async () => {
    const a = agent({ resolveRoutine: async () => MORNING_BRIEFING, playMusic: () => {}, listReminders: async () => [] });
    const r = await a.processVoiceInput('run my morning routine');
    assert.equal(r.actionName, 'run_routine', r.speechReply);
  });
});
