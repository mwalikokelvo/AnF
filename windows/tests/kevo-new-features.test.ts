/**
 * Tests for new Kevo capabilities (news briefing, reading resume, music discover).
 * Derived from public docs of leading assistants and open APIs.
 */
import { formatNewsBriefing, fetchNewsHeadlines } from '../src/workspace/jarvis/voice/kevo-news';
import { formatReadingResume } from '../src/workspace/jarvis/voice/kevo-reading-resume';
import { formatDiscoverResult } from '../src/workspace/jarvis/voice/kevo-music-discover';

describe('Kevo new features', () => {
  test('news briefing formats headlines', () => {
    const items = [{ title: 'Test headline', link: '', pubDate: '' }];
    const out = formatNewsBriefing(items);
    expect(out).toContain('Test headline');
    expect(out).toContain('headlines');
  });

  test('reading resume handles null', () => {
    expect(formatReadingResume(null)).toContain('no recent reading');
  });

  test('music discover formats results', () => {
    const out = formatDiscoverResult('jazz', ['Track A', 'Track B']);
    expect(out).toContain('jazz');
    expect(out).toContain('Track A');
  });
});
