/**
 * Voice requests to hide the playing song for a month (rescued stranded
 * idea): "hide this song for a month", "hide this track for 30 days",
 * "unhide this song", "how many songs are hidden". Parsing/replies only;
 * the Music Hub owns the hidden list, queue removal, and library filter.
 */
import { bareRequest } from './kevo-fun';
import { cleanSpokenTitle } from './kevo-whats-playing';

export type HideRequest =
  | { kind: 'hide'; days: number }
  | { kind: 'unhide' }
  | { kind: 'count' };

const THIS = '(?:this|that|the current) (?:song|track)';

export function parseHideRequest(lower: string): HideRequest | null {
  const said = bareRequest(lower.toLowerCase().replace(/[‘’]/g, "'"));
  if (/^how many (?:songs|tracks) (?:are|have i) hidden$/.test(said)) return { kind: 'count' };
  if (new RegExp(`^(?:unhide|bring back|show) ${THIS}(?: again)?$`).test(said)) return { kind: 'unhide' };
  const m = said.match(new RegExp(`^hide ${THIS}(?: for (?:a month|30 days|(\\d{1,3}) days?))?$`));
  if (m) return { kind: 'hide', days: m[1] ? Math.min(365, Math.max(1, Number(m[1]))) : 30 };
  return null;
}

export interface HideOutcome {
  ok: boolean;
  changed: boolean;
  count: number;
  title?: string;
  until?: number;
  saved?: boolean;
}

export function formatHideReply(req: HideRequest, res: HideOutcome): string {
  const title = res.title ? `"${cleanSpokenTitle(res.title)}"` : 'This song';
  if (req.kind === 'count') {
    return res.count === 0
      ? 'No songs are hidden right now, sir.'
      : `${res.count} song${res.count === 1 ? ' is' : 's are'} hidden, sir. They return on their own when their month is up.`;
  }
  if (!res.ok) return 'Nothing is playing to hide right now, sir.';
  if (res.saved === false) return `${title} could not be saved as hidden — storage refused it, sir, so it stays visible.`;
  if (req.kind === 'unhide') {
    return res.changed ? `${title} is back in your library, sir.` : `${title} was not hidden, sir.`;
  }
  const days = req.days;
  return res.changed
    ? `Hidden ${title} for ${days} day${days === 1 ? '' : 's'}, sir. It leaves the queue and library, then returns on its own.`
    : `${title} is already hidden, sir.`;
}
