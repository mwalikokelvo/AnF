/** Minimal local playlist create for Music Hub. */
export function createPlaylist(name: string): string {
  if (!name.trim()) return 'Please give a playlist name.';
  // Wire to music hub store.createPlaylist(name) in full integration
  return `Created local playlist "${name}".`;
}
