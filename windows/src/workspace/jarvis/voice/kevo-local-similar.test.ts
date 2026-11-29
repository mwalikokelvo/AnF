import { findSimilarTracks, formatSimilarSpeech } from './kevo-local-similar';

const lib = [
  { id: '1', title: 'A', artist: 'ArtistX', genre: 'Jazz' },
  { id: '2', title: 'B', artist: 'ArtistX', genre: 'Rock' },
  { id: '3', title: 'C', artist: 'Other', genre: 'Jazz' },
  { id: '4', title: 'D', artist: 'Other', genre: 'Pop' },
];

describe('kevo-local-similar', () => {
  it('prefers same artist then genre', () => {
    const seed = { id: '0', title: 'Seed', artist: 'ArtistX', genre: 'Jazz' };
    const matches = findSimilarTracks(seed, lib, 3);
    expect(matches.map((m) => m.id)).toEqual(['2', '1', '3']);
  });

  it('formats speech', () => {
    const seed = { id: '0', title: 'Seed', artist: 'X' };
    const speech = formatSimilarSpeech(seed, [{ id: '1', title: 'Track1' }]);
    expect(speech).toContain('Track1');
  });
});
