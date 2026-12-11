/**
 * Voice request to play the Music Hub's Liked mix.
 * "play my liked songs", "play my favorites" / "favourites", "start my liked mix".
 */

/** True when the whole request is to play the liked songs / favorites. */
export function parseLikedRequest(lower: string): boolean {
  const said = lower.replace(/[.!?]+$/, '').trim();
  return /^(?:(?:play|start|put on) (?:my |the )?(?:liked (?:songs|tracks|music|mix)|favou?rites|favou?rite songs)|play liked)$/.test(said);
}
