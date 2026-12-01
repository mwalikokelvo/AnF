/**
 * "What am I working on?" / context snapshot for Kevo.
 * Inspired by Siri AI on-screen awareness and Gemini screen context.
 * Fully local. From Grok research branch 2026-12.
 */

function bareRequest(lower: string): string {
  return lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^kevo[\s,]+/, '')
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+(?:please|kevo|for me)$/, '');
}

export type WorkspaceSnapshot = {
  view?: string;
  openDocuments?: string[];
  currentTrack?: { title: string; artist?: string } | null;
  focusActive?: boolean;
  focusMinutesLeft?: number;
  pendingReminders?: number;
};

/** "what am i working on", "what's on my desk", "context snapshot". */
export function isContextSnapshotRequest(lower: string): boolean {
  const said = bareRequest(lower);
  return /^(?:what am i (?:working on|doing)|what(?:'s| is) on (?:my )?(?:desk|screen|workspace)|(?:give me (?:a |the )?)?(?:context|workspace) (?:snapshot|summary)|where am i(?: right now)?|status of (?:my )?workspace)$/.test(said);
}

export function formatContextSnapshot(snap: WorkspaceSnapshot): string {
  const parts: string[] = [];
  if (snap.view && snap.view.trim()) parts.push(`you are in ${snap.view.trim()}`);
  if (snap.openDocuments && snap.openDocuments.length) {
    const docs = snap.openDocuments.slice(0, 3).join(', ');
    const more = snap.openDocuments.length > 3 ? ` and ${snap.openDocuments.length - 3} more` : '';
    parts.push(`open: ${docs}${more}`);
  }
  if (snap.currentTrack?.title) {
    const by = snap.currentTrack.artist ? ` by ${snap.currentTrack.artist}` : '';
    parts.push(`playing ${snap.currentTrack.title}${by}`);
  }
  if (snap.focusActive && typeof snap.focusMinutesLeft === 'number') {
    parts.push(`focus session with about ${snap.focusMinutesLeft} minute${snap.focusMinutesLeft === 1 ? '' : 's'} left`);
  }
  if (typeof snap.pendingReminders === 'number' && snap.pendingReminders > 0) {
    parts.push(`${snap.pendingReminders} pending reminder${snap.pendingReminders === 1 ? '' : 's'}`);
  }
  if (!parts.length) return 'Your workspace looks quiet, sir. No open documents or active session noted.';
  return `Right now ${parts.join('; ')}, sir.`;
}
