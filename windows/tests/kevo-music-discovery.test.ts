import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseLyricsRequest, formatLyricsReply, firstLyricLines, trackLabel } from '../src/workspace/jarvis/voice/kevo-lyrics';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';

const LRC = `[ti:Midnight City]
[ar:M83]
[00:01.00] Waiting in a car
[00:05.00] Waiting for a ride in the dark
[00:10.00] The night is young
plain line with no stamp
[00:15.00] [Chorus]
[00:20.00] The city is my church`;

describe('Kevo: lyrics by voice', () => {
  it('parses current-track lyrics requests', () => {
    assert.deepEqual(parseLyricsRequest('what are the lyrics'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest("kevo, what are the lyrics?"), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('show me the lyrics'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('what are the lyrics to this song'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('lyrics for this song'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('read the lyrics'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('sing along'), { kind: 'current' });
    assert.deepEqual(parseLyricsRequest('lyrics'), { kind: 'current' });
  });

  it('parses named-song lyrics requests', () => {
    assert.deepEqual(parseLyricsRequest('what are the lyrics to Bohemian Rhapsody by Queen'), {
      kind: 'song',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
    });
    assert.deepEqual(parseLyricsRequest('lyrics to Hello by Adele'), { kind: 'song', title: 'Hello', artist: 'Adele' });
    assert.deepEqual(parseLyricsRequest('show me the lyrics for Imagine'), { kind: 'song', title: 'Imagine' });
    assert.deepEqual(parseLyricsRequest('what are the lyrics to this track'), { kind: 'current' });
  });

  it('does not mistake other music requests for lyrics', () => {
    assert.equal(parseLyricsRequest('play bohemian rhapsody'), null);
    assert.equal(parseLyricsRequest("what's playing"), null);
    assert.equal(parseLyricsRequest('pause music'), null);
    assert.deepEqual(parseLyricsRequest('what are the lyrics to the song'), { kind: 'current' });
  });

  it('reads only the opening lines, timestamps stripped', () => {
    const lines = firstLyricLines(LRC);
    // The provider keeps only the timed lines once any exist, so the plain
    // line is dropped; the bracket-only "[Chorus]" direction is stripped here.
    assert.deepEqual(lines, [
      'Waiting in a car',
      'Waiting for a ride in the dark',
      'The night is young',
      'The city is my church',
    ]);
    assert.equal(firstLyricLines(LRC, 2).length, 2);
    assert.deepEqual(firstLyricLines(''), []);
    assert.deepEqual(firstLyricLines('   '), []);
  });

  it('says honestly when no lyrics exist instead of inventing them', () => {
    assert.equal(
      formatLyricsReply({ title: 'Unknown Song', artist: 'Nobody' }, null),
      "I couldn't find lyrics for Unknown Song by Nobody, sir.",
    );
    assert.equal(
      formatLyricsReply({ title: 'Unknown Song' }, ''),
      "I couldn't find lyrics for Unknown Song, sir.",
    );
    const reply = formatLyricsReply({ title: 'Midnight City', artist: 'M83' }, LRC);
    assert.ok(reply.startsWith('Here are the first lines of Midnight City by M83, sir.'));
    assert.ok(reply.includes('Waiting in a car'));
    assert.ok(!reply.includes('[00:01.00]'));
    assert.ok(reply.includes('The full lyrics are in the Music Hub.'));
    assert.equal(trackLabel({ title: 'Hello', artist: 'Adele' }), 'Hello by Adele');
    assert.equal(trackLabel({ title: 'Hello' }), 'Hello');
  });

  it('answers lyrics for the current track through the dispatcher', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => ({ title: 'Midnight City', artist: 'M83' }),
      getLyricsForTrack: async () => LRC,
    });
    const res = await agent.processVoiceInput('What are the lyrics?');
    assert.equal(res.handled, true);
    assert.equal(res.actionName, 'lyrics');
    assert.ok(res.speechReply.includes('Waiting in a car'));
    assert.ok(!res.speechReply.includes('[00:01.00]'));
  });

  it('says so when the current track has no lyrics, and when nothing plays', async () => {
    const noLyrics = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => ({ title: 'Rare Track', artist: 'Someone' }),
      getLyricsForTrack: async () => null,
    });
    const res1 = await noLyrics.processVoiceInput('what are the lyrics');
    assert.equal(res1.speechReply, "I couldn't find lyrics for Rare Track by Someone, sir.");

    const nothingPlaying = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => null,
      getLyricsForTrack: async () => LRC,
    });
    const res2 = await nothingPlaying.processVoiceInput('what are the lyrics');
    assert.ok(res2.speechReply.includes('Nothing is playing right now'));

    const named = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => null,
      getLyricsForTrack: async (track) => (track.title.toLowerCase() === 'imagine' ? 'Imagine all the people\nLiving for today' : null),
    });
    const res3 = await named.processVoiceInput('what are the lyrics to Imagine');
    assert.ok(res3.speechReply.includes('Imagine all the people'));
  });

  it('refuses lyrics when online lookups are off', async () => {
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      onlineLookupsEnabled: () => false,
      getCurrentTrack: () => ({ title: 'Midnight City', artist: 'M83' }),
      getLyricsForTrack: async () => LRC,
    });
    const res = await agent.processVoiceInput('what are the lyrics');
    assert.equal(res.status, 'failure');
    assert.ok(res.speechReply.includes('Online lookups are off'));
  });

  it('executes the lyrics action via executeKevoAction', async () => {
    const context = {
      switchView: () => {},
      onlineLookupsEnabled: () => true,
      getCurrentTrack: () => ({ title: 'Starlight', artist: 'Muse' }),
      getLyricsForTrack: async () => 'Far away\nThis ship is taking me far away',
    };
    const result = await executeKevoAction('lyrics', {}, context);
    assert.equal(result.handled, true);
    assert.equal(result.actionName, 'lyrics');
    assert.ok(result.speechReply.includes('Far away'));
    assert.equal(result.status, 'success');

    const named = await executeKevoAction(
      'lyrics',
      { title: 'Imagine', artist: 'John Lennon' },
      { ...context, getLyricsForTrack: async () => null },
    );
    assert.equal(named.speechReply, "I couldn't find lyrics for Imagine by John Lennon, sir.");

    const off = await executeKevoAction('lyrics', {}, { ...context, onlineLookupsEnabled: () => false });
    assert.equal(off.status, 'failure');
    assert.ok(off.speechReply.includes('Online lookups are off'));
  });
});
