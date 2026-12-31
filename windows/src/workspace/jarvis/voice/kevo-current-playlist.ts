/**
 * Spoken current playlist: "what playlist is this", "what playlist am I listening to".
 * Uses context getCurrentTrack. Local only, read-only.
 */

export function isCurrentPlaylistRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:what playlist is this|what playlist am i listening to|which playlist is playing|current playlist)$/.test(said);
}

export function currentPlaylistReply(track: { playlist?: string } | null): string {
  if (!track || !track.playlist) return 'No playlist is playing.';
  return `This is the ${track.playlist} playlist.`;
}
