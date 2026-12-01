/**
 * Tests for the three new Kevo capabilities added on the grok/ branch:
 * - Clipboard read/write
 * - Voice playlist builder (Spotify-inspired UX on open sources)
 * - System status summary
 */

import { readClipboard, writeClipboard, formatClipboardReply, setClipboardAdapter, memoryClipboardAdapter } from '../src/workspace/jarvis/voice/kevo-clipboard';
import { createOrGetPlaylist, addTracksToPlaylist, formatPlaylistCreated, searchOpenTracks, listPlaylistNames } from '../src/workspace/jarvis/voice/kevo-playlist';
import { getSystemStatus, formatSystemStatus, setMockSystemStatus } from '../src/workspace/jarvis/voice/kevo-system-status';

describe('Kevo Clipboard', () => {
  beforeEach(() => {
    setClipboardAdapter(memoryClipboardAdapter);
  });

  test('reads empty clipboard', async () => {
    await writeClipboard('');
    const text = await readClipboard();
    expect(formatClipboardReply(text)).toBe('Your clipboard is empty.');
  });

  test('writes and reads text', async () => {
    const ok = await writeClipboard('Hello from Kevo');
    expect(ok).toBe(true);
    const text = await readClipboard();
    expect(text).toBe('Hello from Kevo');
    expect(formatClipboardReply(text)).toContain('Hello from Kevo');
  });

  test('truncates long clipboard text', () => {
    const long = 'a'.repeat(300);
    const reply = formatClipboardReply(long);
    expect(reply.length).toBeLessThan(250);
    expect(reply).toContain('…');
  });
});

describe('Kevo Voice Playlist (Spotify-inspired)', () => {
  test('creates playlist and adds tracks', async () => {
    const tracks = await searchOpenTracks('jazz');
    expect(tracks.length).toBeGreaterThan(0);
    const added = addTracksToPlaylist('Chill Jazz', tracks);
    expect(added).toBe(tracks.length);
    expect(listPlaylistNames()).toContain('Chill Jazz');
    expect(formatPlaylistCreated('Chill Jazz', added)).toContain('added');
  });

  test('does not duplicate tracks', async () => {
    const tracks = await searchOpenTracks('piano');
    addTracksToPlaylist('Focus', tracks);
    const addedAgain = addTracksToPlaylist('Focus', tracks);
    expect(addedAgain).toBe(0);
  });
});

describe('Kevo System Status', () => {
  test('formats battery and disk', async () => {
    setMockSystemStatus({ batteryPercent: 55, charging: true, freeDiskGb: 10.2 });
    const status = await getSystemStatus();
    const spoken = formatSystemStatus(status);
    expect(spoken).toContain('55 percent');
    expect(spoken).toContain('charging');
    expect(spoken).toContain('10.2');
  });

  test('handles missing battery', async () => {
    setMockSystemStatus({ freeDiskGb: 20 });
    const spoken = formatSystemStatus(await getSystemStatus());
    expect(spoken).toContain('not available');
  });
});
