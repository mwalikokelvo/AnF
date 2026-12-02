import { isNewsRequest, getNewsHeadlines } from '../src/workspace/jarvis/voice/kevo-news';
import { isSystemStatusRequest } from '../src/workspace/jarvis/voice/kevo-system-status';
import { parsePlaylistCreate, parseAddToPlaylist } from '../src/workspace/jarvis/voice/kevo-playlist';

describe('Kevo new features', () => {
  test('news request detection', () => {
    expect(isNewsRequest("what's in the news")).toBe('world');
    expect(isNewsRequest('tech news')).toBe('tech');
    expect(isNewsRequest('play music')).toBeNull();
  });

  test('system status request', () => {
    expect(isSystemStatusRequest("how's my computer")).toBe(true);
    expect(isSystemStatusRequest('disk space')).toBe(true);
    expect(isSystemStatusRequest('play music')).toBe(false);
  });

  test('playlist parsing', () => {
    expect(parsePlaylistCreate('create a playlist called Workout')).toBe('Workout');
    expect(parseAddToPlaylist('add this song to playlist Chill')).toBe('Chill');
  });

  // Live network test is optional; skip in CI if no net.
  test.skip('news fetch (network)', async () => {
    const h = await getNewsHeadlines('world');
    expect(h).toContain('headlines');
  });
});
