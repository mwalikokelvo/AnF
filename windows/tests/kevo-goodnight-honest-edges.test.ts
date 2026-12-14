import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { cancelSleepTimer, getSleepTimer } from '../src/workspace/jarvis/voice/kevo-sleep-timer';

// Edges for #394 "goodnight says what actually happened" that its own test
// (empty library) does not cover. (Grok, Test Writer)

const track = (i: number, genre: string) => ({ id: `t${i}`, title: `Song ${i}`, artist: 'A', genre, tags: [genre] });
const calmLibrary = () => Array.from({ length: 8 }, (_, i) => track(i, 'ambient'));

function agent(ctx: Record<string, unknown>) {
  return new JarvisVoiceAgent({ switchView: () => {}, announce: () => {}, ...ctx } as any);
}

async function goodnight(ctx: Record<string, unknown>) {
  const r = await agent(ctx).processVoiceInput('goodnight');
  assert.equal(r.actionName, 'goodnight');
  return r.speechReply ?? '';
}

describe('#394 goodnight: the reply matches what happened', () => {
  afterEach(() => { cancelSleepTimer(); });

  it('says the volume was lowered and the calm mix started when both happen', async () => {
    const said = await goodnight({
      setMusicVolume: () => 20,
      getMusicLibrary: calmLibrary,
      playTracks: async (q: unknown[]) => ({ ok: true, count: q.length }),
    });
    assert.match(said, /Volume lowered/);
    assert.match(said, /calm mix started/);
    assert.doesNotMatch(said, /not lowered|no calm mix/);
    assert.match(said, /30-minute sleep timer/);
  });

  it('does not claim a mix started when the Music Hub refuses to play it (ok: false)', async () => {
    const said = await goodnight({
      setMusicVolume: () => 20,
      getMusicLibrary: calmLibrary,
      playTracks: async () => ({ ok: false, count: 0 }),
    });
    assert.match(said, /no calm mix could start/);
    assert.doesNotMatch(said, /calm mix started/);
  });

  it('does not claim a mix started when playTracks resolves with nothing', async () => {
    const said = await goodnight({
      setMusicVolume: () => 20,
      getMusicLibrary: calmLibrary,
      playTracks: async () => undefined,
    });
    assert.match(said, /no calm mix could start/);
  });

  it('with no Music Hub at all it lowers nothing, starts nothing and says both', async () => {
    const said = await goodnight({});
    assert.match(said, /Volume not lowered \(no Music Hub\)/);
    assert.match(said, /no calm mix could start/);
    assert.doesNotMatch(said, /Volume lowered|calm mix started/);
  });

  it('a hub that can play but has no library getter starts no mix and says so', async () => {
    const plays: unknown[] = [];
    const said = await goodnight({
      setMusicVolume: () => 20,
      playTracks: async (q: unknown[]) => { plays.push(q); return { ok: true, count: q.length }; },
    });
    assert.equal(plays.length, 0);
    assert.match(said, /Volume lowered/);
    assert.match(said, /no calm mix could start/);
  });

  it('volume without a player: lowered is true, the mix is not', async () => {
    const said = await goodnight({ setMusicVolume: () => 20, getMusicLibrary: calmLibrary });
    assert.match(said, /Volume lowered/);
    assert.match(said, /no calm mix could start/);
  });

  it('the sleep timer it mentions is really running for 30 minutes', async () => {
    await goodnight({});
    const t = getSleepTimer();
    assert.equal(t.active, true);
    assert.ok(t.remainingMinutes > 29 && t.remainingMinutes <= 30, String(t.remainingMinutes));
  });

  it('does not call a shuffle of non-calm music a calm mix', async () => {
    const plays: Array<Array<{ genre: string }>> = [];
    const said = await goodnight({
      setMusicVolume: () => 20,
      getMusicLibrary: () => Array.from({ length: 8 }, (_, i) => track(i, 'rock')),
      playTracks: async (q: Array<{ genre: string }>) => { plays.push(q); return { ok: true, count: q.length }; },
    });
    assert.equal(plays.length, 1, 'something still plays');
    assert.ok(plays[0].every((t) => t.genre === 'rock'));
    assert.doesNotMatch(said, /calm mix started/, said);
    assert.match(said, /shuffle/i, said);
  });

  it('a mix made only of calm-tagged tracks is still called a calm mix', async () => {
    const lib = [...Array.from({ length: 4 }, (_, i) => track(i, 'rock')), ...Array.from({ length: 3 }, (_, i) => track(10 + i, 'piano'))];
    const plays: Array<Array<{ genre: string }>> = [];
    const said = await goodnight({
      setMusicVolume: () => 20,
      getMusicLibrary: () => lib,
      playTracks: async (q: Array<{ genre: string }>) => { plays.push(q); return { ok: true, count: q.length }; },
    });
    assert.ok(plays[0].every((t) => t.genre === 'piano'));
    assert.match(said, /calm mix started/);
  });
});
