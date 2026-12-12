export interface SponsorBlockSegment {
  category: string;
  startSec: number;
  endSec: number;
  actionType: string;
}

export interface SponsorCheckResult {
  shouldSkip: boolean;
  jumpToSec?: number;
  category?: string;
}

export class SponsorBlockEngine {
  private readonly segments: SponsorBlockSegment[];

  constructor(segments: SponsorBlockSegment[]) {
    this.segments = [...segments];
  }

  checkTimestamp(sec: number): SponsorCheckResult {
    for (const seg of this.segments) {
      if (seg.actionType === 'skip' && sec >= seg.startSec && sec < seg.endSec) {
        return {
          shouldSkip: true,
          jumpToSec: seg.endSec,
          category: seg.category,
        };
      }
    }
    return { shouldSkip: false };
  }

  getTotalTimeSavedSec(): number {
    return this.segments
      .filter((seg) => seg.actionType === 'skip' && seg.endSec > seg.startSec)
      .reduce((total, seg) => total + (seg.endSec - seg.startSec), 0);
  }
}

/** YouTube video ids are 11 URL-safe characters. */
const YOUTUBE_ID = /^[a-zA-Z0-9_-]{11}$/;

/** Categories the player skips: paid sponsor reads and channel intros. */
export const SPONSORBLOCK_CATEGORIES = ['sponsor', 'intro'] as const;

const SPONSORBLOCK_API = 'https://sponsorblock.info/api/skipSegments';

/**
 * The YouTube video id for a track, from its `yt:<id>` / `stream:yt:<id>` id.
 * Anything else (local files, radio, Spotify catalogue ids) is not a YouTube
 * video, so there is nothing to look up.
 */
export function sponsorBlockVideoId(track: { id?: string }): string | null {
  const id = track.id || '';
  const videoId = id.startsWith('stream:yt:')
    ? id.slice('stream:yt:'.length)
    : id.startsWith('yt:')
      ? id.slice(3)
      : '';
  return YOUTUBE_ID.test(videoId) ? videoId : null;
}

/**
 * Validates one SponsorBlock `/api/skipSegments` answer into the segments the
 * engine understands. Malformed entries are dropped, never trusted: the answer
 * is community data, and a bad segment must not be able to seek the player
 * somewhere strange.
 */
export function parseSponsorBlockSegments(value: unknown): SponsorBlockSegment[] {
  if (!Array.isArray(value)) return [];
  const segments: SponsorBlockSegment[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as { segment?: unknown; category?: unknown; actionType?: unknown };
    const range = raw.segment;
    if (!Array.isArray(range) || range.length !== 2) continue;
    const [startSec, endSec] = range as unknown[];
    if (typeof startSec !== 'number' || typeof endSec !== 'number' || !Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec < 0 || endSec <= startSec) continue;
    if (typeof raw.category !== 'string' || !(SPONSORBLOCK_CATEGORIES as readonly string[]).includes(raw.category) || typeof raw.actionType !== 'string' || !raw.actionType) continue;
    segments.push({ category: raw.category, startSec, endSec, actionType: raw.actionType });
  }
  return segments;
}

/**
 * Looks up a YouTube video's sponsor/intro segments from the SponsorBlock
 * community database (no key, public API). A 404 means the video has no
 * segments, so it comes back as an empty list; any other failure throws, and
 * the caller treats that as "no skipping" — playback is never blocked on it.
 */
export async function fetchSponsorBlockSegments(videoId: string, fetchImpl: typeof fetch = fetch): Promise<SponsorBlockSegment[]> {
  if (!YOUTUBE_ID.test(videoId)) throw Error('Not a YouTube video id.');
  const url = `${SPONSORBLOCK_API}?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent(JSON.stringify(SPONSORBLOCK_CATEGORIES))}`;
  const res = await fetchImpl(url);
  if (res.status === 404) return [];
  if (!res.ok) throw Error(`SponsorBlock lookup failed (${res.status}).`);
  return parseSponsorBlockSegments(await res.json());
}
