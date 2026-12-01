/**
 * Local DJ / mood queue for Music Hub.
 * Inspired by Spotify DJ requests: map spoken mood to local filters. Fully offline.
 * From Grok research branch 2026-12.
 */

function bareRequest(lower: string): string {
  return lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^kevo[\s,]+/, '')
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|kevo|for me)$/, '');
}

export type LocalTrack = {
  title: string;
  artist?: string;
  album?: string;
  tags?: string[];
  energy?: number;
};

export type MoodKind = 'chill' | 'upbeat' | 'focus' | 'evening' | 'workout' | 'happy' | 'sad' | 'random';

const MOOD_KEYWORDS: Record<MoodKind, RegExp> = {
  chill: /\b(chill|relax|calm|lofi|lo-fi|ambient|soft|mellow)\b/,
  upbeat: /\b(upbeat|energetic|hype|party|dance|fast)\b/,
  focus: /\b(focus|study|concentration|deep work|instrumental)\b/,
  evening: /\b(evening|night|late night|wind down|sunset)\b/,
  workout: /\b(workout|gym|run|cardio|training)\b/,
  happy: /\b(happy|feel.?good|cheerful|bright)\b/,
  sad: /\b(sad|melancholy|blue|heartbreak)\b/,
  random: /\b(random|surprise|anything|shuffle)\b/,
};

/** "play chill music", "dj evening tracks", "shuffle upbeat from my library". */
export function parseMoodDjRequest(lower: string): MoodKind | null {
  const said = bareRequest(lower);
  if (!/\b(music|tracks?|songs?|playlist|mix|dj|queue|shuffle)\b/.test(said) && !/^(?:dj|mood) .+/.test(said)) {
    return null;
  }
  for (const [mood, re] of Object.entries(MOOD_KEYWORDS) as [MoodKind, RegExp][]) {
    if (re.test(said)) return mood;
  }
  return null;
}

const MOOD_TAG_HINTS: Record<string, string[]> = {
  chill: ['chill', 'lofi', 'ambient', 'jazz', 'acoustic', 'soft'],
  upbeat: ['pop', 'dance', 'edm', 'party', 'upbeat'],
  focus: ['instrumental', 'classical', 'study', 'focus', 'piano'],
  evening: ['evening', 'night', 'soul', 'r&b', 'jazz'],
  workout: ['workout', 'hip-hop', 'rock', 'electronic', 'edm'],
  happy: ['happy', 'pop', 'indie', 'feel-good'],
  sad: ['sad', 'ballad', 'emo', 'indie'],
};

function scoreTrack(track: LocalTrack, mood: MoodKind): number {
  if (mood === 'random') return Math.random();
  const blob = `${track.title} ${track.artist ?? ''} ${track.album ?? ''} ${(track.tags ?? []).join(' ')}`.toLowerCase();
  const hints = MOOD_TAG_HINTS[mood] || [];
  let score = 0;
  for (const h of hints) if (blob.includes(h)) score += 2;
  if (typeof track.energy === 'number') {
    if (mood === 'upbeat' || mood === 'workout') score += track.energy * 3;
    if (mood === 'chill' || mood === 'evening' || mood === 'sad') score += (1 - track.energy) * 3;
    if (mood === 'focus') score += (1 - Math.abs(track.energy - 0.4)) * 2;
  }
  return score + Math.random() * 0.3;
}

export function buildMoodQueue(library: LocalTrack[], mood: MoodKind, limit = 12): LocalTrack[] {
  if (!library.length) return [];
  const ranked = [...library].map((t) => ({ t, s: scoreTrack(t, mood) })).sort((a, b) => b.s - a.s);
  const picked = ranked.slice(0, Math.min(limit, ranked.length)).map((x) => x.t);
  return picked.length ? picked : library.slice(0, Math.min(limit, library.length));
}

export function formatMoodQueueReply(mood: MoodKind, queue: LocalTrack[]): string {
  if (!queue.length) return 'Your Music Hub library is empty, sir. Add tracks first.';
  const sample = queue
    .slice(0, 3)
    .map((t) => (t.artist ? `${t.title} by ${t.artist}` : t.title))
    .join('; ');
  const more = queue.length > 3 ? ` and ${queue.length - 3} more` : '';
  return `Queued ${queue.length} ${mood} track${queue.length === 1 ? '' : 's'}: ${sample}${more}, sir.`;
}
