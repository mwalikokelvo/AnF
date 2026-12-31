/**
 * Voice requests around the Music Hub's Liked list (favorites):
 * "play my liked songs", "like this song", "unlike this track",
 * "how many liked songs do I have", "is this song liked".
 * Parsing and replies only; the hub owns the favorites list (the same one
 * its heart button changes), so voice and the hub never disagree.
 */

import { bareRequest } from './kevo-fun';
import { cleanSpokenTitle } from './kevo-whats-playing';

/** True when the whole request is to play the liked songs / favorites. */
export function parseLikedRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:(?:play|start|put on) (?:my |the )?(?:liked (?:songs|tracks|music|mix)|favou?rites|favou?rite songs)|play liked)$/.test(said);
}

export type LikeRequest =
  | { kind: 'like' }
  | { kind: 'unlike' }
  | { kind: 'count' }
  | { kind: 'is-liked' };

const THIS = '(?:this|that|the current) (?:song|track)';
const LIST = '(?:my |the )?(?:liked (?:songs|tracks|music|list)|favou?rites|favou?rite songs)';

/**
 * A like/unlike/count question about the Liked list, or null. Whole request
 * only: "I like this song" is a statement, "like this song on YouTube" is
 * not the hub's list, and "play my liked songs" stays parseLikedRequest's.
 */
export function parseLikeRequest(lower: string): LikeRequest | null {
  const said = bareRequest(lower.toLowerCase().replace(/[‘’]/g, "'"));
  if (new RegExp(`^(?:how many (?:liked (?:songs|tracks)|favou?rites|favou?rite songs)(?: do i have)?|how many songs (?:have i|did i) liked)$`).test(said)) return { kind: 'count' };
  if (new RegExp(`^(?:is ${THIS} (?:liked|a favou?rite|in ${LIST})|have i liked ${THIS}|did i like ${THIS})$`).test(said)) return { kind: 'is-liked' };
  if (new RegExp(`^(?:unlike|unfavou?rite) ${THIS}$`).test(said)
    || new RegExp(`^(?:remove|take) ${THIS} (?:from|out of) ${LIST}$`).test(said)) return { kind: 'unlike' };
  if (new RegExp(`^(?:like|favou?rite) ${THIS}$`).test(said)
    || new RegExp(`^(?:add|save|put) ${THIS} (?:to|in) ${LIST}$`).test(said)) return { kind: 'like' };
  return null;
}

/** What the hub reports after a like/unlike: the real new state, never assumed. */
export interface LikeOutcome {
  ok: boolean;
  liked: boolean;
  /** False when it was already in that state, so the reply does not claim a change. */
  changed: boolean;
  count: number;
  title?: string;
}

/** Spoken reply for like/unlike, naming the track and the real Liked count. */
export function formatLikeReply(req: LikeRequest, res: LikeOutcome): string {
  const title = res.title ? `"${cleanSpokenTitle(res.title)}"` : 'This song';
  const total = `${res.count} liked song${res.count === 1 ? '' : 's'}`;
  if (!res.ok) return 'Nothing is playing to like right now, sir.';
  if (req.kind === 'like') {
    return res.changed
      ? `Liked ${title}, sir. You have ${total}.`
      : `${title} is already in your liked songs, sir. You have ${total}.`;
  }
  return res.changed
    ? `Removed ${title} from your liked songs, sir. You have ${total} left.`
    : `${title} was not in your liked songs, sir. You have ${total}.`;
}

/** Spoken reply for "how many liked songs do I have". */
export function formatLikedCountReply(count: number): string {
  if (count === 0) return 'You have no liked songs yet, sir. Say "like this song" while one is playing.';
  return `You have ${count} liked song${count === 1 ? '' : 's'}, sir.`;
}
