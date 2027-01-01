/**
 * Errand bots (original): link-to-address watch, refund follow-up,
 * timed session stopper. Local core only — nothing here scrapes a
 * platform (their terms bar bots), logs into an account, or sends a
 * message. Clues come from text the owner can see and pastes; a refund
 * draft sends only after exact-draft approval through a connection the
 * owner grants; a session stop runs through an owner-granted adapter
 * and is done only on the service's own proof text.
 */

export interface ListingClues {
  addresses: string[]; prices: number[];
  beds: number | null; baths: number | null; sqft: number | null;
}

const ADDR = /\b\d{1,6}\s+(?:[A-Z][a-zA-Z.'-]+\s+){0,4}(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Blvd|Boulevard|Way|Pl|Place|Ter|Terrace|Cir|Circle|Hwy|Highway)\b\.?/g;
const PRICE = /\$\s?([\d,]+(?:\.\d+)?)\s*([kKmM])?\b/g;
const TRACKING = new Set(['igsh', 'igshid', 'utm_source', 'utm_medium', 'utm_campaign', 'si', 'feature']);

export function cleanErrandLink(raw: string): string {
  const u = new URL(raw.trim());
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('need http(s) link');
  u.username = ''; u.password = ''; // userinfo never stored
  const drop: string[] = [];
  u.searchParams.forEach((_v, k) => { if (TRACKING.has(k.toLowerCase())) drop.push(k); });
  for (const k of drop) u.searchParams.delete(k);
  return u.toString();
}

export function listingClues(text: string): ListingClues {
  const t = text || '';
  const num = (re: RegExp) => { const m = t.match(re); return m ? Number(m[1].replace(/,/g, '')) : null; };
  const prices = new Set<number>();
  for (const m of t.matchAll(PRICE)) {
    const mult = { k: 1e3, m: 1e6 }[(m[2] || '').toLowerCase()] ?? 1;
    prices.add(Math.round(Number(m[1].replace(/,/g, '')) * mult));
  }
  return {
    addresses: [...new Set([...t.matchAll(ADDR)].map((m) => m[0].trim()))],
    prices: [...prices].sort((a, b) => a - b),
    beds: num(/(\d+(?:\.\d+)?)\s*(?:bed|bd|br)\b/i),
    baths: num(/(\d+(?:\.\d+)?)\s*(?:bath|ba)\b/i),
    sqft: num(/([\d,]+)\s*(?:sq\.?\s?ft|sqft|square feet)\b/i),
  };
}

/** Public search queries to identify a listing; never a scrape. */
export function addressQueries(clues: ListingClues, area = ''): string[] {
  const qs = clues.addresses.map((a) => `"${a}" ${area} listing price`.replace(/\s+/g, ' ').trim());
  if (!qs.length && (clues.beds || clues.prices.length)) {
    const bits = [area, clues.beds && `${clues.beds} bed`, clues.baths && `${clues.baths} bath`,
      clues.sqft && `${clues.sqft} sqft`,
      clues.prices.length && `$${Math.max(...clues.prices).toLocaleString('en-US')}`].filter(Boolean);
    qs.push(`${bits.join(' ')} home for sale`);
  }
  return qs;
}

export interface PriceWatch {
  link: string; clues: ListingClues; queries: string[];
  listPrice: number | null; listPriceGuessed: boolean;
  soldPrice: number | null; status: 'watching' | 'done';
}

export function startPriceWatch(link: string, pastedText: string, area = ''): PriceWatch {
  const clues = listingClues(pastedText);
  return { link: cleanErrandLink(link), clues, queries: addressQueries(clues, area),
    listPrice: clues.prices.length ? Math.max(...clues.prices) : null,
    listPriceGuessed: !/\b(listed|list price|asking)\b/i.test(pastedText),
    soldPrice: null, status: 'watching' };
}

export function recordSale(w: PriceWatch, soldPrice: number) {
  if (w.status === 'done') throw new Error('sale already recorded');
  if (!(soldPrice > 0)) throw new Error('sold price must be positive');
  w.soldPrice = Math.round(soldPrice); w.status = 'done';
  const delta = w.listPrice == null ? null : w.soldPrice - w.listPrice;
  return { listPrice: w.listPrice, listPriceGuessed: w.listPriceGuessed,
    soldPrice: w.soldPrice, delta,
    deltaPct: delta == null || !w.listPrice ? null : Math.round(1000 * delta / w.listPrice) / 10 };
}

// ------------------------------------------------------------ refund lane
export interface RefundCase {
  merchant: string; whatHappened: string; evidence: string; ask: string;
  orderRef: string; draft: string; approvedDraft: string | null;
  sends: number; maxSends: number;
  status: 'awaiting_approval' | 'approved' | 'waiting_reply' | 'done' | 'unknown';
  resolutionCodes: string[];
}

export function refundDraft(c: Pick<RefundCase, 'merchant' | 'whatHappened' | 'evidence' | 'ask' | 'orderRef' | 'sends'>): string {
  const open = c.sends === 0 ? 'Hello,'
    : c.sends === 1 ? 'Hello, following up on my message below.'
    : 'Hello, following up again — this is still unresolved.';
  return `Subject: Help with my order${c.orderRef ? ` ${c.orderRef}` : ''} - ${c.merchant}\n\n`
    + `${open} ${c.whatHappened} Evidence attached: ${c.evidence}. `
    + `Could you please make this right with a ${c.ask}? Thank you.`;
}

export function startRefundCase(merchant: string, whatHappened: string, evidence: string,
  ask = 'refund or replacement', orderRef = ''): RefundCase {
  if (!merchant.trim() || !whatHappened.trim() || !evidence.trim())
    throw new Error('merchant, true facts, evidence required - nothing invented');
  const c: RefundCase = { merchant, whatHappened, evidence, ask, orderRef, draft: '',
    approvedDraft: null, sends: 0, maxSends: 3, status: 'awaiting_approval', resolutionCodes: [] };
  c.draft = refundDraft(c);
  return c;
}

/** Approval binds to the exact draft text; editing it revokes approval. */
export function approveRefundDraft(c: RefundCase): RefundCase {
  if (c.status === 'done') throw new Error('case already closed');
  if (c.sends >= c.maxSends) throw new Error('follow-up cap reached; human decides');
  c.approvedDraft = c.draft; c.status = 'approved'; return c;
}

export function markRefundSent(c: RefundCase): RefundCase {
  if (c.status !== 'approved' || c.approvedDraft !== c.draft)
    throw new Error('no send without approval of this exact draft');
  if (c.sends >= c.maxSends) throw new Error('follow-up cap reached; human decides');
  c.sends += 1; c.approvedDraft = null; c.status = 'waiting_reply';
  c.draft = refundDraft(c); // next follow-up, needs its own approval
  return c;
}

/** Close only on the merchant's own confirmation; denials never close. */
export function recordRefundReply(c: RefundCase, replyText: string): boolean {
  const t = (replyText || '').trim();
  if (!t) throw new Error('empty reply is not a reply');
  if (c.status !== 'waiting_reply') throw new Error('reply only after a send, never on a closed case');
  const denied = /\b(denied|declined|cannot|can't|unable|not eligible|no (?:refund|replacement|voucher|credit|free)|not (?:offer|provide|issue)|won't|will not|not yet|in error|reversed|pending|under review|mistake|mistakenly|accidental(?:ly)?|erroneous(?:ly)?|inadvertent(?:ly)?|unintentional(?:ly)?|wrongly|by accident|not|never)\b|n't|\?\s*(?:no|not)\b|\bif\b[^.]{0,60}\bwould\b/i.test(t);
  // a question is not a confirmation ("Have you been refunded?")
  const interrogative = t.split(/(?<=[.!])\s+/).some((seg) =>
    seg.includes('?') && /refund|voucher|credit|replacement|made it right|free meal/i.test(seg));
  const confirmed = !denied && !interrogative && /\b(refunded|refund (?:issued|sent|processed|approved)|vouchers? (?:sent|issued|attached|enclosed)|free meal vouchers?|credit (?:issued|applied)|replacement (?:sent|shipped)|made it right)\b/i.test(t);
  if (confirmed) c.resolutionCodes = [...new Set(t.match(/\b[A-Z0-9]{4,}-[A-Z0-9]{4,}(?:-[A-Z0-9]+)?\b/g) ?? [])];
  if (confirmed) c.status = 'done';
  else if (c.sends >= c.maxSends) c.status = 'unknown'; // cap: human decides
  else c.status = 'awaiting_approval';
  return confirmed;
}

// ------------------------------------------------------- session stopper
export interface SessionStopPlan {
  service: string; startedAt: number; freeMinutes: number; bufferMin: number;
  ratePerHour: number | null; stopAt: number; cliffAt: number; warning: string;
}

export const SESSION_WARNING =
  'Stopping in-app may still incur idle/occupancy fees if you stay plugged in or parked; check site rules.';

export function planSessionStop(service: string, startedAtMs: number, freeMinutes: number,
  ratePerHour: number | null = null, bufferMin = 5, nowMs = Date.now()): SessionStopPlan {
  if (!(freeMinutes > 0)) throw new Error('freeMinutes must be positive');
  if (bufferMin < 0 || bufferMin >= freeMinutes) throw new Error('buffer must be smaller than the free window');
  if (ratePerHour != null && ratePerHour < 0) throw new Error('rate cannot be negative');
  if (startedAtMs > nowMs + 60_000) throw new Error('startedAt is in the future');
  if (startedAtMs + freeMinutes * 60_000 <= nowMs) throw new Error('free window already over; stop it yourself now');
  return { service, startedAt: startedAtMs, freeMinutes, bufferMin, ratePerHour,
    cliffAt: startedAtMs + freeMinutes * 60_000,
    stopAt: startedAtMs + (freeMinutes - bufferMin) * 60_000, warning: SESSION_WARNING };
}

export function sessionReceipt(p: SessionStopPlan, stoppedAtMs: number) {
  const overH = Math.max(0, stoppedAtMs - p.cliffAt) / 3_600_000;
  return { stopAt: p.stopAt, cliffAt: p.cliffAt, stoppedAt: stoppedAtMs,
    minutesEarly: Math.round((p.cliffAt - stoppedAtMs) / 6000) / 10,
    // unknown rate is unknown cost, never a false $0; idle fees after an
    // in-app stop are not included either way
    overageCost: p.ratePerHour == null ? null : Math.round(overH * p.ratePerHour * 100) / 100,
    idleFeesIncluded: false };
}

/** Done only on the service's own unnegated proof text. */
export function verifySessionStopped(verifyText: string, observed: string): boolean {
  const v = verifyText.trim().toLowerCase(), o = (observed || '').trim().toLowerCase();
  if (!v || !o) return false;
  const i = o.indexOf(v);
  if (i < 0) return false;
  if (/(\bnot\b|\bno\b|\bnever\b|\bunable\b|\bfailed\b|\bcannot\b|n't)[^.\n]*$/.test(o.slice(Math.max(0, i - 40), i))) return false;
  return !/^[^.\n]{0,40}\b(failed|false|still|not|no)\b/.test(o.slice(i + v.length, i + v.length + 48));
}
