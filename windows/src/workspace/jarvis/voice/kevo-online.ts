/**
 * Kevo's online lookups (Wikipedia, word definitions, currency rates, translation, trivia) share one switch, on unless
 * the owner says "turn off online lookups" (the owner's choice, 22 Nov 2026): each sends what was asked about to a free
 * public service. Weather has its own switch.
 */

/** `text` is optional: only feeds that read raw text (BBC RSS) need it; the JSON lookups never do. */
export type LookupFetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text?: () => Promise<string> }>;

export const ONLINE_LOOKUPS_OFF =
  'Online lookups are off. They send what you ask about to free public services: Wikipedia, a dictionary, a currency rate service, a translation service and a trivia quiz. Say turn on online lookups to allow them.';

/** One GET with an 8 second limit. A network failure says plainly that `service` did not answer. */
export async function onlineGet(url: string, service: string, fetchFn?: LookupFetch, headers?: Record<string, string>, timeoutMs = 8000): Promise<Awaited<ReturnType<LookupFetch>>> {
  const send: LookupFetch = fetchFn ?? ((u, init) => fetch(u, { headers: init?.headers, signal: AbortSignal.timeout(timeoutMs) }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // The deadline holds for any fetch, so a service that never answers cannot hold Kevo past it.
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timed out')), timeoutMs); });
    return await Promise.race([send(url, headers && { headers }), late]);
  } catch {
    throw new Error(`${service} did not answer. Check the internet connection.`);
  } finally {
    clearTimeout(timer);
  }
}

/** "turn on online lookups" is true, "turn off online lookups" false, anything else null. */
export function parseOnlineLookupsSwitch(lower: string): boolean | null {
  const said = lower
    .replace(/[.!?]+$/, '')
    .trim()
    .replace(/^(?:(?:can|could|would|will) you(?: please)?|please)[\s,]+/, '')
    .replace(/[\s,]+please$/, '');
  const m = /^(?:(?:turn|switch) (on|off) (?:the )?online (?:lookups?|answers)|(?:turn|switch) (?:the )?online (?:lookups?|answers) (on|off)|(enable|allow|disable) (?:the )?online (?:lookups?|answers))$/.exec(said);
  if (!m) return null;
  const word = m[1] ?? m[2] ?? m[3];
  return word === 'on' || word === 'enable' || word === 'allow';
}

/**
 * The line every price carries. AnF has no buy, sell, trade, order or
 * transfer tool, the guard refuses those names outright, and price results
 * are kept out of the model tool loop — so a price can never come back as a
 * synthesised "you should sell". This says the same thing to the user, in
 * the answer itself, where a reel's Jarvis would have given the call.
 */
export const FINANCIAL_PRICE_BOUNDARY =
  'Read-only price only: I do not buy, sell or trade, and I do not recommend buying or selling.';

/**
 * When a price is from, in UTC so it means the same thing everywhere: the
 * source's own timestamp when it sent a plausible one, otherwise the moment
 * AnF checked, labelled as such. A price with no time invites being read as
 * live forever.
 */
export function priceTimeLine(source: string, sourceUnixSeconds: unknown, nowMs: number): string {
  const stamp = (ms: number) => `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  const ms = typeof sourceUnixSeconds === 'number' && Number.isFinite(sourceUnixSeconds)
    ? sourceUnixSeconds * 1000 : NaN;
  // Plausible: after 2000 and not from the future beyond a clock's slack.
  return Number.isFinite(ms) && ms > 946_684_800_000 && ms <= nowMs + 300_000
    ? `Source: ${source}, as of ${stamp(ms)}.`
    : `Source: ${source}, checked ${stamp(nowMs)}.`;
}

/**
 * A price change as it will actually be spoken, or undefined when it is not
 * one. The guard is on the ROUNDED value, not only the raw one: a price above
 * zero cannot have fallen 100% or more, and -99.99% passed a raw `> -100`
 * check only to be read out as "-100.0%". A change that rounds to zero is
 * spoken as plain zero, never "+0.0" or "-0.0".
 */
export function spokenPriceChangePct(value: unknown, digits: number): string | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= -100) return undefined;
  const rounded = Number(value.toFixed(digits));
  if (rounded <= -100) return undefined;
  return rounded === 0 ? (0).toFixed(digits) : `${rounded > 0 ? '+' : ''}${rounded.toFixed(digits)}`;
}
