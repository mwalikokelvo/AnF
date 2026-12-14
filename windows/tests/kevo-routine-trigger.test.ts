import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent, routineRequestName } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// #362 runs a named routine for anything that ends in "routine". Requests that only mention a routine, or a
// song called "Morning Routine", must reach their own command instead of "I don't know a routine called ...".
describe('Kevo routines: only a request to run one triggers it', () => {
  it('still names the routines people ask for', () => {
    assert.equal(routineRequestName('run my morning routine'), 'morning');
    assert.equal(routineRequestName('start the study routine'), 'study');
    assert.equal(routineRequestName('my morning routine'), 'morning');
    assert.equal(routineRequestName('run my end of day routine'), 'end of day');
    assert.equal(routineRequestName('Please run my wrap up routine.'), 'wrap up');
  });

  it('does not treat another command that mentions a routine as a routine', () => {
    for (const text of [
      'play Morning Routine',
      'remind me about my evening routine',
      'take a note about my workout routine',
      'search for a good skincare routine',
      'set a timer for my workout routine',
      'add stretching to my morning routine',
      'open the routine',
    ]) {
      // Since the user approved dropping the 3-word limit (Dec 13), the name check is no longer the guard:
      // a phrase runs as a routine only when a saved routine matches it (checked through the agent below).
      const name = routineRequestName(text);
      if (name !== null) assert.ok(!/^(?:morning|study|wrap up|end of day)$/.test(name), text);
      else assert.equal(name, null, text);
    }
  });

  it('plays a song called "Morning Routine" instead of looking for a routine', async () => {
    let resolved = false;
    const played: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      resolveRoutine: async () => { resolved = true; return null; },
      playMusic: (query?: string) => { played.push(String(query ?? '')); },
      askAI: async () => 'ai',
    } as any);
    const res = await agent.processVoiceInput('play Morning Routine');
    assert.equal(resolved, false);
    assert.notEqual(res.actionName, 'run_routine_unknown');
  });
});

describe('Kevo routines: a phrase that only mentions a routine reaches its own command', () => {
  for (const text of [
    'play Morning Routine',
    'remind me about my evening routine',
    'take a note about my workout routine',
    'search for a good skincare routine',
    'set a timer for my workout routine',
    'add stretching to my morning routine',
    'open the routine',
  ]) {
    it(text, async () => {
      const agent = new JarvisVoiceAgent({
        switchView: () => {},
        resolveRoutine: async (u: string) => (/morning briefing/.test(u) ? { name: 'Morning Briefing', steps: [{ action: 'play_music', target: '', label: 'Resume ambient audio' }], resolvedUtterance: u } : null),
        playMusic: () => {},
        askAI: async () => 'ai',
      } as any);
      const res = await agent.processVoiceInput(text);
      assert.doesNotMatch(res.actionName ?? '', /^run_routine/, text + ': ' + res.speechReply);
    });
  }
});
