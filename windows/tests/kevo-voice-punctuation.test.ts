import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDiceRequest } from '../src/workspace/jarvis/voice/kevo-fun';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

// Speech-to-text usually ends a sentence with a full stop ("Skip ahead 30 seconds.").
// Snooze and dice already accept that; seeking inside a track must too.
describe('seek inside the track, said as a full sentence', () => {
  const agent = (calls: string[]) =>
    new JarvisVoiceAgent({
      switchView: () => {},
      getCurrentTrack: () => ({ title: 'Song' }),
      seekRelative: (s: number) => {
        calls.push('rel ' + s);
        return true;
      },
      seekToStart: () => {
        calls.push('start');
        return true;
      },
    });

  it('understands seek phrases with a trailing full stop, question or exclamation mark', async () => {
    const calls: string[] = [];
    const a = agent(calls);
    for (const said of ['Skip ahead 30 seconds.', 'Go back 10 seconds.', 'Start this song over!', 'jump ahead 15 secs?']) {
      const res = await a.processVoiceInput(said);
      assert.equal(res.actionName, 'seek_track', said);
      assert.equal(res.status, 'success', said);
    }
    assert.deepEqual(calls, ['rel 30', 'rel -10', 'start', 'rel 15']);
  });
});

describe('spelled-out dice counts eleven to twenty, more phrasings', () => {
  it('reads the short dN form and "with N sides" with a spelled-out count', () => {
    assert.deepEqual(parseDiceRequest('roll eleven d6'), { count: 11, sides: 6 });
    assert.deepEqual(parseDiceRequest('throw twenty d20'), { count: 20, sides: 20 });
    assert.deepEqual(parseDiceRequest('roll nineteen dice with 8 sides'), { count: 19, sides: 8 });
    assert.deepEqual(parseDiceRequest('kevo, roll fifteen dice please'), { count: 15, sides: 6 });
    assert.deepEqual(parseDiceRequest('roll twenty dice.'), { count: 20, sides: 6 });
  });
  it('still rolls nothing above twenty', () => {
    assert.equal(parseDiceRequest('roll twenty one dice'), null);
    assert.equal(parseDiceRequest('roll twenty-one dice'), null);
  });
});
