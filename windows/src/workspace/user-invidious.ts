/**
 * The user's own Invidious instance — and only theirs.
 *
 * AnF bundles no Invidious or Piped instance and ships no extraction or
 * ad-bypass code. If the user pastes an https instance they chose and
 * acknowledges the notice below, AnF asks that instance for metadata only
 * (search results, titles, playlists, captions); playback always stays in
 * the official YouTube embed, ads intact. The acknowledgement does not
 * transfer liability: it records that the user chose the instance and
 * understands AnF provides none.
 */
import { gatedFetch, onlineLookupsEnabled, ONLINE_LOOKUPS_OFF } from './online-lookups';
import { hasSafeFetch, safeFetchText } from './safe-fetch';

export const INVIDIOUS_CONSENT_TEXT =
  'I am adding an Invidious instance I chose myself. AnF provides no instance and no ad-bypass or downloading. ' +
  'AnF will ask my instance for metadata only; playback stays in the official YouTube player. ' +
  'I understand this acknowledgement does not transfer liability, and I am responsible for my choice of instance and for following the terms that apply to it.';

const KEY = 'anf-user-invidious-instance';
const CONSENT_VERSION = 1;

export interface UserInvidiousInstance { url: string; consentedAt: string }

/** Normalised https base URL for a user-pasted instance, or null. Origin plus optional base path; no credentials, query or fragment. */
export function normalizeInvidiousInstance(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  try {
    const u = new URL(input.trim());
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return null;
    const path = u.pathname.replace(/\/+$/, '');
    return u.origin + path;
  } catch { return null; }
}

let memory: UserInvidiousInstance | null | undefined;

/** The consented user instance, or null when none was added (the default). */
export function userInvidiousInstance(): UserInvidiousInstance | null {
  if (memory !== undefined) return memory;
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const url = normalizeInvidiousInstance(parsed?.url);
    memory = url && parsed?.consentVersion === CONSENT_VERSION && typeof parsed?.consentedAt === 'string'
      ? { url, consentedAt: parsed.consentedAt } : null;
  } catch { memory = null; }
  return memory;
}

/** Save the user's instance. Refuses without the acknowledgement, and refuses anything but https. */
export function setUserInvidiousInstance(input: string, acknowledged: boolean): UserInvidiousInstance {
  if (!acknowledged) throw new Error('Please read and acknowledge the notice before adding your instance.');
  const url = normalizeInvidiousInstance(input);
  if (!url) throw new Error('Paste your instance as an https address, for example https://invidious.example.org');
  memory = { url, consentedAt: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify({ ...memory, consentVersion: CONSENT_VERSION })); } catch { /* this session only */ }
  return memory;
}

export function clearUserInvidiousInstance(): void {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
}

/**
 * Metadata request to the user's instance. Desktop goes through Rust
 * safe_fetch (https, public hosts, capped) so no instance host needs a CSP
 * entry; elsewhere plain gated fetch. Callers read JSON/text only — stream
 * URLs in a reply are never parsed or kept.
 */
export async function fetchUserInstance(url: string, fetchImpl?: typeof fetch): Promise<Response> {
  if (!onlineLookupsEnabled()) throw new Error(ONLINE_LOOKUPS_OFF);
  const base = userInvidiousInstance()?.url;
  if (!base || !(url === base || url.startsWith(base + '/'))) {
    throw new Error('No Invidious instance is set. Add your own https instance in Music Hub, or paste a YouTube link to play in the official player.');
  }
  if (!fetchImpl && hasSafeFetch()) {
    const kind = url.includes('/captions/') ? 'captions' : 'json';
    const res = await safeFetchText(url, kind);
    return new Response(res.body, { headers: { 'content-type': res.contentType || 'application/json' } });
  }
  return (fetchImpl ?? gatedFetch)(url, { signal: AbortSignal.timeout(6000) });
}
