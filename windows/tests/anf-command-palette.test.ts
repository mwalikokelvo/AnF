/**
 * AnF Command Palette Tests (AnF -> AnF).
 * Verifies that the global Ctrl/Cmd+K command palette exposes a AnF command group that routes
 * through the same JarvisActionContext the voice agent uses.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { anfCommands, type PaletteCommand } from '../src/workspace/anf-commands';
import type { JarvisActionContext } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

interface ContextCalls {
  switchViews: string[];
  playsMusic: number;
  pausesMusic: number;
  nextTracks: number;
  previousTracks: number;
}

function makeContext(): { ctx: JarvisActionContext; calls: ContextCalls } {
  const calls: ContextCalls = { switchViews: [], playsMusic: 0, pausesMusic: 0, nextTracks: 0, previousTracks: 0 };
  const ctx = {
    switchView: (view: string) => { calls.switchViews.push(view); },
    playMusic: () => { calls.playsMusic++; },
    pauseMusic: () => { calls.pausesMusic++; },
    nextTrack: () => { calls.nextTracks++; },
    previousTrack: () => { calls.previousTracks++; },
  } as JarvisActionContext;
  return { ctx, calls };
}

describe('AnF Command Palette', () => {
  it('exposes the AnF command group', () => {
    const { ctx } = makeContext();
    const commands = anfCommands(ctx);
    const labels = commands.map((c) => c.label);
    for (const expected of ['AnF · play music', 'AnF · pause music', 'AnF · next track', 'AnF · previous track', 'AnF · open Music Hub', 'AnF · open AnF desk']) {
      assert.ok(labels.includes(expected), `missing command: ${expected}`);
    }
  });

  it('routes music commands through the action context', () => {
    const { ctx, calls } = makeContext();
    const byLabel = new Map<string, PaletteCommand>(anfCommands(ctx).map((c) => [c.label, c]));
    byLabel.get('AnF · play music')!.run();
    byLabel.get('AnF · pause music')!.run();
    byLabel.get('AnF · next track')!.run();
    byLabel.get('AnF · previous track')!.run();
    assert.equal(calls.playsMusic, 1);
    assert.equal(calls.pausesMusic, 1);
    assert.equal(calls.nextTracks, 1);
    assert.equal(calls.previousTracks, 1);
  });

  it('routes view commands through the context switchView', () => {
    const { ctx, calls } = makeContext();
    const byLabel = new Map<string, PaletteCommand>(anfCommands(ctx).map((c) => [c.label, c]));
    byLabel.get('AnF · open Music Hub')!.run();
    byLabel.get('AnF · open AnF desk')!.run();
    assert.deepEqual(calls.switchViews, ['music', 'jarvis']);
  });

  it('is safe without a context', () => {
    const commands = anfCommands({} as JarvisActionContext);
    assert.ok(commands.length > 0);
    for (const c of commands) {
      assert.doesNotThrow(() => c.run());
    }
  });

  it('is safe when the context is null or undefined', () => {
    for (const ctx of [null, undefined]) {
      const commands = anfCommands(ctx);
      assert.equal(commands.length, 6);
      for (const c of commands) assert.doesNotThrow(() => c.run());
    }
  });

  it('survives a partially built context and rapid repeated runs', () => {
    let lastView = '';
    const partial = { switchView: (view: string) => { lastView = view; } } as JarvisActionContext;
    const commands = anfCommands(partial);
    for (let i = 0; i < 20; i++) for (const c of commands) c.run();
    assert.equal(lastView, 'jarvis');
  });

  it('does not swallow a real failure from the action context', () => {
    const ctx = { playMusic: () => { throw new Error('music service down'); } } as unknown as JarvisActionContext;
    const play = anfCommands(ctx).find((c) => c.label === 'AnF · play music')!;
    assert.throws(() => play.run(), /music service down/);
  });
});
