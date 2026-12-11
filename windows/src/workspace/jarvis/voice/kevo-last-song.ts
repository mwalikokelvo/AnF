/**
 * Voice question for the track played just before the current one.
 * "what was the last song", "what song was that", "what was the previous track".
 * Not a request to skip back.
 */

/** True when the whole request is asking for the previous track. */
export function parseLastSongRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:what(?: was| is|'s) (?:the )?(?:last|previous) (?:song|track)|what song was that|what song did i just hear|what was that song)$/.test(said);
}
