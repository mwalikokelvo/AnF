/**
 * Voice helpers for local playlists (Music Hub).
 * Trigger: "create a playlist called Workout", "add this song to playlist".
 * Implementation is local; no proprietary Spotify code.
 */
export function parsePlaylistCreate(lower: string): string | null {
  const m = lower.match(/\b(?:create|make|start) (?:a |the )?playlist (?:called |named )?(.+)/);
  return m ? m[1].trim() : null;
}

export function parseAddToPlaylist(lower: string): string | null {
  const m = lower.match(/\badd (?:this |the )?(?:song|track) to (?:the |my )?playlist (.+)/);
  return m ? m[1].trim() : null;
}

export function isPlaylistRequest(lower: string): boolean {
  return /\b(create|make|add to) (?:a |the )?playlist\b/.test(lower);
}
