import { describe, it, expect, vi } from 'vitest';
import { formatSpotifyResults } from '../src/workspace/jarvis/voice/kevo-spotify';
import { formatNews } from '../src/workspace/jarvis/voice/kevo-news';
import { formatStock } from '../src/workspace/jarvis/voice/kevo-stocks';

describe('Kevo new capabilities', () => {
  it('formats Spotify results', () => {
    const tracks = [
      { id: '1', name: 'Song A', artist: 'Artist X', externalUrl: 'https://open.spotify.com/track/1' },
      { id: '2', name: 'Song B', artist: 'Artist Y', externalUrl: 'https://open.spotify.com/track/2' },
    ];
    const speech = formatSpotifyResults(tracks);
    expect(speech).toContain('Song A');
    expect(speech).toContain('Artist X');
    expect(speech).toContain('2 tracks');
  });

  it('formats news headlines', () => {
    const items = [{ title: 'Breaking news one' }, { title: 'Another story' }];
    const speech = formatNews(items);
    expect(speech).toContain('Breaking news one');
    expect(speech).toContain('Top headlines');
  });

  it('formats stock quote', () => {
    const speech = formatStock({ symbol: 'AAPL', price: 150.25, ok: true });
    expect(speech).toContain('AAPL');
    expect(speech).toContain('150.25');
  });

  it('handles missing stock', () => {
    const speech = formatStock({ symbol: 'BAD', ok: false });
    expect(speech).toContain('could not get');
  });
});
