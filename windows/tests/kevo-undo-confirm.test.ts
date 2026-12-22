/**
 * Undo beats confirm (Dec 21, 2026): reversible actions run at once and
 * "undo" reverses them; irreversible actions park behind a confirmation
 * only the user can answer — a model-supplied confirm flag changes nothing.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UndoStack } from '../src/workspace/jarvis/voice/kevo-undo';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import type { JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';

describe('UndoStack', () => {
  it('reverses newest first and names what it undid', async () => {
    const done: string[] = [];
    const stack = new UndoStack(() => 1_000);
    stack.record('first', () => { done.push('first'); });
    stack.record('second', () => { done.push('second'); });
    assert.deepEqual(stack.history(), ['second', 'first']);
    const res = await stack.undo();
    assert.deepEqual(res, { ok: true, label: 'second' });
    assert.deepEqual(done, ['second']);
  });

  it('caps depth, dropping the oldest', async () => {
    const stack = new UndoStack(() => 0, 60_000, 3);
    for (const label of ['a', 'b', 'c', 'd']) stack.record(label, () => {});
    assert.deepEqual(stack.history(), ['d', 'c', 'b']);
  });

  it('expires entries past the window instead of reversing stale state', async () => {
    let now = 0;
    const stack = new UndoStack(() => now, 1_000);
    stack.record('old', () => { throw new Error('must not run'); });
    now = 2_000;
    assert.deepEqual(await stack.undo(), { ok: false, reason: 'expired' });
    assert.deepEqual(await stack.undo(), { ok: false, reason: 'empty' });
  });

  it('reports a failed reverse, never swallows it', async () => {
    const stack = new UndoStack(() => 0);
    stack.record('volume back to 35 percent', () => { throw new Error('hub gone'); });
    const res = await stack.undo();
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.reason, 'failed');
      assert.match(res.error ?? '', /hub gone/);
    }
  });
});

function context(overrides?: Partial<JarvisActionContext>): JarvisActionContext {
  return { switchView: () => {}, ...overrides };
}

describe('voice undo', () => {
  it('"volume 70" then "undo" returns to the previous level', async () => {
    let level = 35;
    const agent = new JarvisVoiceAgent(context({
      getMusicVolume: () => level,
      getMusicMuted: () => false,
      setMusicVolume: (change) => {
        if (change.kind === 'set') level = change.level;
        return level;
      },
    }));
    const set = await agent.processVoiceInput('set the volume to 70');
    assert.equal(level, 70);
    assert.match(set.speechReply, /70/);
    const undone = await agent.processVoiceInput('undo');
    assert.equal(level, 35);
    assert.equal(undone.actionName, 'undo');
    assert.match(undone.speechReply, /volume back to 35 percent/);
    const again = await agent.processVoiceInput('undo');
    assert.match(again.speechReply, /nothing to undo/i);
    agent.dispose();
  });

  it('shuffle change is undoable', async () => {
    let shuffle = false;
    const agent = new JarvisVoiceAgent(context({
      getPlaybackModes: () => ({ shuffle, repeat: 'off' as const }),
      setShuffle: (on) => { shuffle = on ?? !shuffle; return shuffle; },
      setRepeat: () => 'off' as const,
    }));
    await agent.processVoiceInput('turn shuffle on');
    assert.equal(shuffle, true);
    await agent.processVoiceInput('undo that');
    assert.equal(shuffle, false);
    agent.dispose();
  });
  it('no-op mute records nothing; undo restores mute with level', async () => {
    let level = 35;
    let muted = true;
    const agent = new JarvisVoiceAgent(context({
      getMusicVolume: () => level,
      getMusicMuted: () => muted,
      setMusicVolume: (change) => {
        if (change.kind === 'mute') muted = true;
        else if (change.kind === 'unmute') muted = false;
        else { muted = false; if (change.kind === 'set') level = change.level; }
        return level;
      },
    }));
    await agent.processVoiceInput('mute');
    assert.deepEqual(agent.undoHistory(), []);
    await agent.processVoiceInput('set the volume to 70');
    assert.equal(muted, false);
    await agent.processVoiceInput('undo');
    assert.equal(level, 35);
    assert.equal(muted, true);
    agent.dispose();
  });

  it('chained "volume 70 and undo" splits and runs both', async () => {
    let level = 35;
    const agent = new JarvisVoiceAgent(context({
      getMusicVolume: () => level,
      getMusicMuted: () => false,
      setMusicVolume: (change) => {
        if (change.kind === 'set') level = change.level;
        return level;
      },
    }));
    await agent.processVoiceInput('set the volume to 70 and undo');
    assert.equal(level, 35);
    agent.dispose();
  });

  it('dry-run forget everything leaves no live approval', async () => {
    let cleared = false;
    const agent = new JarvisVoiceAgent(context({
      dryRun: true,
      clearFacts: async () => { cleared = true; return true; },
    }));
    const asked = await agent.processVoiceInput('forget everything');
    assert.equal(asked.actionName, 'approval_requested');
    assert.equal(agent.getPendingApproval(), null);
    await agent.processVoiceInput('yes');
    assert.equal(cleared, false);
    agent.dispose();
  });
});

describe('unforgeable confirm', () => {
  it('model-supplied confirm=true does not run a whole-list clear', async () => {
    let parked: unknown = null;
    const res = await executeKevoAction(
      'clear_shopping_list',
      { confirm: true, confirmed: true, approved: true },
      context({ requestApproval: (approval) => { parked = approval; } }),
    );
    assert.equal(res.actionName, 'approval_requested');
    assert.ok(parked, 'clear parked behind the user, not run');
  });

  it('with no way to ask the user, a confirm-class action refuses', async () => {
    const res = await executeKevoAction('clear_shopping_list', { confirm: true }, context());
    assert.equal(res.handled, false);
    assert.equal(res.reason, 'CONFIRMATION_UNAVAILABLE');
  });

  it('forget everything waits, expires unanswered, and never runs', async () => {
    let now = 0;
    let cleared = false;
    const agent = new JarvisVoiceAgent(context({
      now: () => now,
      clearFacts: async () => { cleared = true; return true; },
    }));
    const asked = await agent.processVoiceInput('forget everything');
    assert.equal(asked.actionName, 'approval_requested');
    assert.equal(cleared, false);
    now = 91_000; // past the 90s window
    assert.equal(agent.getPendingApproval(), null);
    const late = await agent.processVoiceInput('yes');
    assert.notEqual(late.actionName, 'approval_approved');
    assert.equal(cleared, false);
    agent.dispose();
  });
});
