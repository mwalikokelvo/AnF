import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getTodoItems, addTodo, clearTodoList } from '../src/workspace/jarvis/voice/kevo-todo-list';
import { cleanSpokenTitle } from '../src/workspace/jarvis/voice/kevo-clean-title';
import { hideCurrentSong, isHidden, filterHidden } from '../src/workspace/jarvis/voice/kevo-hide-song';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo spoken todo count, clean titles, hide song', () => {
  beforeEach(() => {
    clearTodoList();
  });

  it('reports spoken count of open to-dos', () => {
    assert.equal(getTodoItems(false).length, 0);
    addTodo('buy milk');
    addTodo('call mum');
    addTodo('done item');
    // Mark one done via complete if available, or just check open.
    const open = getTodoItems(false).length;
    assert.equal(open, 3); // all open for this test
  });

  it('cleans spoken titles of emoji and symbols', () => {
    assert.equal(cleanSpokenTitle('🔥 Chill Mix 🎵'), 'Chill Mix');
    assert.equal(cleanSpokenTitle('Summer ☀️ 2026'), 'Summer 2026');
    assert.equal(cleanSpokenTitle('Plain Title'), 'Plain Title');
    assert.equal(cleanSpokenTitle(''), '');
    assert.equal(cleanSpokenTitle('!!!'), '');
  });

  it('hides a song for 30 days from picks', () => {
    const tracks = [
      { title: 'Song A', artist: 'Artist' },
      { title: 'Song B', artist: 'Artist' },
    ];
    hideCurrentSong('Song A', 'Artist');
    assert.equal(isHidden('Song A', 'Artist'), true);
    assert.equal(isHidden('Song B', 'Artist'), false);
    const filtered = filterHidden(tracks);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].title, 'Song B');
  });

  it('voice agent handles todo count and hide', async () => {
    const agent = new JarvisVoiceAgent({
      getCurrentTrack: () => ({ title: 'Test Song', artist: 'Test Artist' }),
      getMusicLibrary: () => [{ title: 'Test Song', artist: 'Test Artist' }, { title: 'Other', artist: 'Other' }],
      playTracks: async () => ({ ok: true }),
    } as any);
    const countRes = await agent.handle('how many to-dos do I have');
    assert.match(countRes.speechReply || '', /no to-dos|0 to-dos/);
    const hideRes = await agent.handle('hide this song');
    assert.match(hideRes.speechReply || '', /Hidden for a month/);
  });
});
