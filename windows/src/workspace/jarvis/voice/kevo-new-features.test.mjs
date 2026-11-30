/**
 * Tests for new Kevo capabilities.
 * Run: node --test windows/src/workspace/jarvis/voice/kevo-new-features.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

function findSimilarTracks(seed, library, limit = 5) {
  if (!seed || !library?.length) return [];
  const scored = library
    .filter(t => t.id !== seed.id)
    .map(t => {
      let score = 0;
      if (seed.genre && t.genre && seed.genre.toLowerCase() === t.genre.toLowerCase()) score += 40;
      if (seed.artist && t.artist && seed.artist.toLowerCase() === t.artist.toLowerCase()) score += 30;
      if (seed.bpm && t.bpm) {
        const diff = Math.abs(seed.bpm - t.bpm);
        if (diff <= 5) score += 20;
        else if (diff <= 15) score += 10;
      }
      if (seed.year && t.year && Math.abs(seed.year - t.year) <= 5) score += 10;
      return { t, score };
    })
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(s => s.t);
}

function formatSimilarSpeech(seed, similar) {
  if (!similar.length) return `I couldn't find tracks similar to ${seed.title}.`;
  return `Tracks similar to ${seed.title}: ${similar.map(t => `${t.title} by ${t.artist || 'unknown'}`).join(', ')}.`;
}

test('findSimilarTracks scores genre and artist', () => {
  const seed = { id: '1', title: 'Seed', artist: 'ArtistA', genre: 'Jazz', bpm: 120 };
  const library = [
    { id: '2', title: 'Match', artist: 'ArtistA', genre: 'Jazz', bpm: 122 },
    { id: '3', title: 'Partial', artist: 'Other', genre: 'Rock', bpm: 90 },
    seed,
  ];
  const result = findSimilarTracks(seed, library, 2);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, 'Match');
  const speech = formatSimilarSpeech(seed, result);
  assert.match(speech, /Match/);
});

test('findSimilarTracks returns empty when no match', () => {
  const seed = { id: '1', title: 'Seed', genre: 'Classical' };
  const library = [{ id: '2', title: 'Other', genre: 'Metal' }];
  assert.deepEqual(findSimilarTracks(seed, library), []);
});

test('formatSimilarSpeech handles empty', () => {
  assert.match(formatSimilarSpeech({ title: 'X' }, []), /couldn't find/);
});
