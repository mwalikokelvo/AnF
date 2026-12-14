import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  JarvisVoiceAgent,
  routineRequestName,
  routineStepUtterance,
  routineResolveUtterance,
} from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { cancelPomodoroVoice } from '../src/workspace/jarvis/voice/kevo-pomodoro';
import type { KevoRoutinePlan } from '../src/workspace/jarvis/voice/kevo-routines';

// The Rust plans in windows/src-tauri/src/kevo_memory.rs, verbatim.
const STUDY_MODE: KevoRoutinePlan = {
  name: 'Study Mode',
  steps: [
    { action: 'pause_music', target: '', label: 'Pause music' },
    { action: 'focus_timer', target: '25m', label: 'Start 25-minute focus timer' },
    { action: 'open_view', target: 'workspace', label: 'Open workspace' },
  ],
  resolvedUtterance: 'Activate study mode',
};

const MORNING_BRIEFING: KevoRoutinePlan = {
  name: 'Morning Briefing',
  steps: [
    { action: 'list_reminders', target: '', label: 'Read due reminders' },
    { action: 'what_was_i_reading', target: '', label: 'Recap last book' },
    { action: 'play_music', target: '', label: 'Resume ambient audio' },
  ],
  resolvedUtterance: 'Morning briefing',
};

describe('Kevo routines: step mapping', () => {
  it('maps each backend step to words the dispatcher understands', () => {
    assert.equal(routineStepUtterance({ action: 'pause_music', target: '', label: 'Pause music' }), 'pause the music');
    assert.equal(routineStepUtterance({ action: 'play_music', target: '', label: 'Resume ambient audio' }), 'play music');
    assert.equal(routineStepUtterance({ action: 'focus_timer', target: '25m', label: 'Start 25-minute focus timer' }), 'start a focus timer for 25 minutes');
    assert.equal(routineStepUtterance({ action: 'focus_timer', target: '', label: 'Focus timer' }), 'start a focus timer for 25 minutes');
    assert.equal(routineStepUtterance({ action: 'open_view', target: 'workspace', label: 'Open workspace' }), 'open workspace');
    assert.equal(routineStepUtterance({ action: 'list_reminders', target: '', label: 'Read due reminders' }), 'list my reminders');
  });

  it('returns null for steps with no voice action, instead of faking them', () => {
    for (const action of ['save_project', 'stop_reading', 'barge_in_clear', 'what_was_i_reading', 'something_new']) {
      assert.equal(routineStepUtterance({ action, target: '', label: action }), null, action);
    }
    assert.equal(routineStepUtterance({ action: 'open_view', target: '', label: 'Open nothing' }), null);
  });

  it('hears the natural routine names the presets use', () => {
    assert.equal(routineResolveUtterance('run my morning routine'), 'run my morning briefing');
    assert.equal(routineResolveUtterance('start the study routine'), 'start the study mode');
    assert.equal(routineResolveUtterance('run my wrap-up routine'), 'run my wrap up session');
    assert.equal(routineResolveUtterance('activate study mode'), 'activate study mode');
  });

  it('names the routine to run, or null for anything else', () => {
    assert.equal(routineRequestName('run my morning routine'), 'morning');
    assert.equal(routineRequestName('activate study mode'), 'study mode');
    assert.equal(routineRequestName('morning briefing'), 'morning briefing');
    assert.equal(routineRequestName('what is my morning routine'), null);
    assert.equal(routineRequestName('tell me a joke'), null);
    assert.equal(routineRequestName('Tell me a very long story'), null);
  });
});

describe('Kevo routines: voice', () => {
  // Study Mode starts a real focus session (1-second interval in the shared engine); cancel it so the process can exit.
  afterEach(() => {
    cancelPomodoroVoice();
  });

  it('runs Study Mode through chaining and names the step with no voice route', async () => {
    let paused = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      pauseMusic: () => { paused = true; },
      resolveRoutine: async () => STUDY_MODE,
    } as any);
    const res = await agent.processVoiceInput('activate study mode');
    assert.equal(paused, true);
    assert.equal(res.actionName, 'run_routine');
    assert.match(res.speechReply, /Study Mode routine:/);
    assert.match(res.speechReply, /Music paused, sir\./);
    assert.match(res.speechReply, /Pomodoro started: 25 minutes of focus, sir\./);
    assert.match(res.speechReply, /I didn't understand "open workspace"\./);
    assert.equal(res.status, 'failure');
  });

  it('runs "my morning routine" and names the step it cannot do', async () => {
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
      listReminders: async () => [],
      resolveRoutine: async () => MORNING_BRIEFING,
    } as any);
    const res = await agent.processVoiceInput('run my morning routine');
    assert.equal(played, true);
    assert.equal(res.actionName, 'run_routine');
    assert.match(res.speechReply, /Morning Briefing routine:/);
    assert.match(res.speechReply, /You have no upcoming reminders, sir\./);
    assert.match(res.speechReply, /Resuming your music, sir\./);
    assert.match(res.speechReply, /Could not do: Recap last book\./);
    assert.equal(res.status, 'failure');
  });

  it('does not treat a request as a routine when no saved routine matches (Kelvin approved Dec 13)', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      resolveRoutine: async () => null,
      askAI: async () => 'ai',
    } as any);
    const res = await agent.processVoiceInput('run my bedtime routine');
    assert.notEqual(res.actionName, 'run_routine_unknown');
    assert.notEqual(res.actionName, 'run_routine');
    assert.doesNotMatch(res.speechReply, /don't know a routine/);
  });

  it('does not run a routine for a question about one', async () => {
    let resolved = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      resolveRoutine: async () => { resolved = true; return MORNING_BRIEFING; },
    } as any);
    const res = await agent.processVoiceInput('what is my morning routine');
    assert.equal(resolved, false);
    assert.notEqual(res.actionName, 'run_routine');
  });

  it('does not delay a non-routine request by a tick: the AI is asked in the same tick', async () => {
    // Regression: an `await` before the routine check deferred the askAI call by a microtask, so a caller
    // that abandoned or answered the AI right after processVoiceInput hung forever (jarvis-overnight-pipeline).
    const asked: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      askAI: async (q) => { asked.push(q); return 'answer'; },
    } as any);
    const pending = agent.processVoiceInput('Tell me a very long story');
    assert.deepEqual(asked, ['Tell me a very long story']);
    assert.equal((await pending).actionName, 'ai_conversation');
  });

  it('chains a routine with a following request', async () => {
    let played = false;
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      playMusic: () => { played = true; },
      listReminders: async () => [],
      resolveRoutine: async () => MORNING_BRIEFING,
    } as any);
    const res = await agent.processVoiceInput('run my morning routine and tell me the time');
    assert.equal(played, true);
    assert.match(res.actionName, /^run_routine\+tell_time$/);
    assert.match(res.speechReply, /Morning Briefing routine:/);
    assert.match(res.speechReply, /It is .* sir\./);
  });
});
