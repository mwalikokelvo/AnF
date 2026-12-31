// Read-only "what Kevo can do" list for the command desk. Every phrase
// here is one the voice agent / palette actually handles today; `needs`
// names the surface that must be available, so the list never promises
// a command whose backing hub is absent. Search + copy only — tapping a
// phrase does not run it.
export interface DeskCapability { group: string; say: string; does: string; needs?: string; }
export const DESK_CAPABILITIES: DeskCapability[] = [
  { group: 'Music', say: 'play music', does: 'Starts or resumes Music Hub playback', needs: 'Music Hub' },
  { group: 'Music', say: 'pause music', does: 'Pauses playback', needs: 'Music Hub' },
  { group: 'Music', say: 'next track', does: 'Skips to the next queued track', needs: 'Music Hub' },
  { group: 'Music', say: 'previous track', does: 'Goes back a track', needs: 'Music Hub' },
  { group: 'Music', say: 'like this song', does: 'Adds the playing song to Liked', needs: 'Music Hub, a song playing' },
  { group: 'Music', say: 'unlike this song', does: 'Removes the playing song from Liked', needs: 'Music Hub, a song playing' },
  { group: 'Music', say: 'how many liked songs do I have', does: 'Counts playable Liked songs', needs: 'Music Hub' },
  { group: 'Music', say: 'play my liked songs', does: 'Plays the Liked mix', needs: 'Music Hub' },
  { group: 'Music', say: 'hide this song for a month', does: 'Hides the playing song from the library and queue for 30 days, then it returns on its own', needs: 'Music Hub, a song playing' },
  { group: 'Music', say: 'unhide this song', does: 'Brings a hidden song back early (panel list also unhides)', needs: 'Music Hub' },
  { group: 'Music', say: 'how many songs are hidden', does: 'Counts songs currently hidden', needs: 'Music Hub' },
  { group: 'Views', say: 'open Music Hub', does: 'Switches to the Music view (palette)' },
  { group: 'Views', say: 'open Kevo desk', does: 'Switches to this desk (palette)' },
];
export function searchCapabilities(query: string, list: DeskCapability[] = DESK_CAPABILITIES): DeskCapability[] {
  const q = query.trim().toLowerCase().slice(0, 100);
  if (!q) return [...list];
  return list.filter((c) => [c.group, c.say, c.does, c.needs ?? ''].join(' ').toLowerCase().includes(q));
}
export function capabilityGroups(list: DeskCapability[]): string[] {
  return [...new Set(list.map((c) => c.group))];
}
