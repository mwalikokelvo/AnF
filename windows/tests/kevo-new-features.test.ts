import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatNewsReply, type NewsItem } from '../src/workspace/jarvis/voice/kevo-news';
import { formatMusicRecs, type MusicRec } from '../src/workspace/jarvis/voice/kevo-mood-music';
import { getTimeInCity } from '../src/workspace/jarvis/voice/kevo-worldclock';

describe('Kevo new features', () => {
  it('formats news headlines gracefully when empty', () => {
    assert.equal(formatNewsReply([]), 'I could not fetch the news right now, sir.');
  });

  it('formats news with sources', () => {
    const items: NewsItem[] = [{ title: 'Test headline', source: 'BBC' }];
    assert.match(formatNewsReply(items), /Test headline from BBC/);
  });

  it('formats music recommendations', () => {
    const recs: MusicRec[] = [{ title: 'Song', artist: 'Artist', mood: 'chill' }];
    assert.match(formatMusicRecs(recs), /For a chill mood/);
  });

  it('returns time for known city', () => {
    const reply = getTimeInCity('tokyo', new Date('2026-01-01T12:00:00Z'));
    assert.match(reply, /Tokyo/);
  });

  it('handles unknown city', () => {
    const reply = getTimeInCity('unknowncity');
    assert.match(reply, /do not have the timezone/);
  });
});
