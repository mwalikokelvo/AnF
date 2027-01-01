/**
 * Errand Bots panel: link-to-address watch, refund follow-up, timed
 * session stopper. Functioning locally — clues/queries/drafts/plans are
 * computed and persisted in this install. Honest limits, in the panel:
 * nothing is scraped, no account is logged into, no message is sent
 * from here; sends/stops run only through a connection the owner
 * grants, after exact-draft approval.
 */
import { h } from '../views/dom';
import {
  approveRefundDraft, markRefundSent, planSessionStop, recordRefundReply,
  recordSale, sessionReceipt, startPriceWatch, startRefundCase, verifySessionStopped,
  type PriceWatch, type RefundCase, type SessionStopPlan,
} from './errand-bots';

const KEY = 'anf-errand-bots-v1';
interface Saved { watch?: PriceWatch; refund?: RefundCase; session?: SessionStopPlan; proofText?: string }

export function createErrandBotsPanel(notify: (t: string) => void) {
  let saved: Saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved; } catch { saved = {}; }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* full/blocked */ } };
  const out = h('pre', { class: 'review-output', role: 'status' });
  const show = (lines: string[]) => { out.textContent = lines.join('\n'); };

  const linkBox = h('input', { class: 'review-input', 'aria-label': 'Listing video or page link', placeholder: 'Paste the listing link' });
  const textBox = h('textarea', { class: 'review-input', rows: 3, 'aria-label': 'Description or transcript text you can see', placeholder: 'Paste the description / transcript text you can see (we never scrape the platform)' });
  const areaBox = h('input', { class: 'review-input', 'aria-label': 'Area or city', placeholder: 'Area / city (optional)' });
  const soldBox = h('input', { class: 'review-input', 'aria-label': 'Sold price', placeholder: 'Sold price, when it sells', inputmode: 'numeric' });

  const merchantBox = h('input', { class: 'review-input', 'aria-label': 'Merchant', placeholder: 'Merchant' });
  const happenedBox = h('input', { class: 'review-input', 'aria-label': 'What happened, true facts', placeholder: 'What happened (true facts only)' });
  const evidenceBox = h('input', { class: 'review-input', 'aria-label': 'Evidence, e.g. receipt photo', placeholder: 'Evidence, e.g. receipt photo' });
  const replyBox = h('textarea', { class: 'review-input', rows: 2, 'aria-label': 'Merchant reply text', placeholder: 'Paste the merchant reply here' });

  const serviceBox = h('input', { class: 'review-input', 'aria-label': 'Session service, e.g. charger', placeholder: 'Service, e.g. apartment charger' });
  const freeBox = h('input', { class: 'review-input', 'aria-label': 'Free minutes', placeholder: 'Free minutes (e.g. 240)', inputmode: 'numeric' });
  const rateBox = h('input', { class: 'review-input', 'aria-label': 'Rate per hour after free window', placeholder: 'Rate $/hour after (e.g. 3, blank = unknown)', inputmode: 'decimal' });
  const agoBox = h('input', { class: 'review-input', 'aria-label': 'Minutes since session started', placeholder: 'Minutes since it started (0 = just now)', inputmode: 'numeric' });
  const proofBox = h('input', { class: 'review-input', 'aria-label': 'Proof text the service shows, e.g. Not Charging', placeholder: 'Proof text to expect, e.g. Not Charging' });
  const observedBox = h('input', { class: 'review-input', 'aria-label': 'What the service actually shows now', placeholder: 'What the service shows now (paste it)' });
  let stopTimer: ReturnType<typeof setTimeout> | undefined;
  const armStopTimer = (p: SessionStopPlan) => {
    if (stopTimer) clearTimeout(stopTimer);
    const delay = p.stopAt - Date.now();
    if (delay <= 0) { notify(`Stop ${p.service} now — free window may be over`); return; }
    // chunk: setTimeout overflows past ~24.8 days and fires immediately
    stopTimer = setTimeout(() => {
      if (Date.now() >= p.stopAt) notify(`Stop ${p.service} now — free window ends ${new Date(p.cliffAt).toLocaleTimeString()}`);
      else armStopTimer(p);
    }, Math.min(delay, 2_147_483_647));
  };

  const btn = (label: string, fn: () => void) =>
    h('button', { class: 'review-btn', type: 'button', onclick: () => { try { fn(); } catch (e) { show([String((e as Error).message)]); } } }, label);

  const restored: string[] = [];
  if (saved.watch) restored.push(`Saved watch: ${saved.watch.link} list ${saved.watch.listPrice ?? '?'}${saved.watch.listPriceGuessed ? ' (guessed)' : ''} status ${saved.watch.status}`);
  if (saved.refund) restored.push(`Saved refund case (${saved.refund.status}, sends ${saved.refund.sends}):`, saved.refund.draft);
  if (saved.session) {
    restored.push(`Saved session plan: stop ${saved.session.service} at ${new Date(saved.session.stopAt).toLocaleString()} (timer re-armed; keep the app open)`);
    if (saved.proofText) proofBox.value = saved.proofText;
    armStopTimer(saved.session);
  }
  if (restored.length) show(restored);

  return h('section', { class: 'desk-panel errand-bots-panel' },
    h('h3', { text: 'Errand Bots' }),
    h('p', { class: 'hint', text: 'Local and honest: no scraping, no account login, nothing sent from this panel. Drafts and stop plans act only through a connection you grant, after your approval.' }),
    h('h4', { text: 'Link-to-address watch' }), linkBox, textBox, areaBox,
    btn('Find clues + watch price', () => {
      saved.watch = startPriceWatch(linkBox.value, textBox.value, areaBox.value.trim());
      persist();
      const w = saved.watch;
      show([`Addresses: ${w.clues.addresses.join('; ') || 'none in pasted text'}`,
        `Prices: ${w.clues.prices.map((p) => `$${p.toLocaleString('en-US')}`).join(', ') || 'none'}`,
        `Beds/baths/sqft: ${w.clues.beds ?? '?'} / ${w.clues.baths ?? '?'} / ${w.clues.sqft ?? '?'}`,
        'Search queries:', ...w.queries.map((q) => `  ${q}`),
        `Watching list price ${w.listPrice ? `$${w.listPrice.toLocaleString('en-US')}` : '(unknown)'}${w.listPriceGuessed ? ' (guessed: several prices in text)' : ''}. Manual watch: run a query above, record the sold price when it sells.`]);
      notify('Price watch saved');
    }),
    soldBox,
    btn('Record sold price', () => {
      if (!saved.watch) throw new Error('Start a watch first');
      const r = recordSale(saved.watch, Number(soldBox.value.replace(/[^0-9.]/g, '')));
      persist();
      show([`List ${r.listPrice ?? '?'}${r.listPriceGuessed ? ' (guessed)' : ''} → sold ${r.soldPrice}; delta ${r.delta ?? '?'} (${r.deltaPct ?? '?'}%)`]);
    }),
    h('h4', { text: 'Refund follow-up (approval first)' }), merchantBox, happenedBox, evidenceBox,
    btn('Draft complaint', () => {
      saved.refund = startRefundCase(merchantBox.value, happenedBox.value, evidenceBox.value);
      persist(); show([saved.refund.draft, '', 'Approve the exact draft before anything sends.']);
    }),
    btn('Approve exact draft', () => {
      if (!saved.refund) throw new Error('Draft a complaint first');
      approveRefundDraft(saved.refund); persist();
      show(['Approved. Send it through your granted connection, then mark sent here.']);
    }),
    btn('Mark sent', () => {
      if (!saved.refund) throw new Error('Draft a complaint first');
      markRefundSent(saved.refund); persist();
      show([`Sent #${saved.refund.sends}. Next follow-up draft (needs its own approval):`, '', saved.refund.draft]);
    }),
    replyBox,
    btn('Record merchant reply', () => {
      if (!saved.refund) throw new Error('Draft a complaint first');
      const closed = recordRefundReply(saved.refund, replyBox.value); persist();
      show([closed ? `Case closed. Saved codes: ${saved.refund.resolutionCodes.join(', ') || 'none'}`
        : `Not closed. Status: ${saved.refund.status}.`]);
    }),
    h('h4', { text: 'Timed session stopper' }), serviceBox, freeBox, rateBox, agoBox, proofBox,
    btn('Plan stop before free window ends', () => {
      if (agoBox.value.trim() === '' || Number.isNaN(Number(agoBox.value)))
        throw new Error('Enter minutes since it started (0 = just now)');
      const ago = Math.max(0, Number(agoBox.value));
      saved.session = planSessionStop(serviceBox.value.trim() || 'session',
        Date.now() - ago * 60_000, Number(freeBox.value),
        rateBox.value.trim() === '' ? null : Number(rateBox.value));
      persist();
      const p = saved.session;
      saved.proofText = proofBox.value; persist();
      armStopTimer(p);
      show([`Stop at ${new Date(p.stopAt).toLocaleString()} (5 min before the ${new Date(p.cliffAt).toLocaleString()} cliff). Timer set in this panel; keep the app open.`,
        p.warning]);
      notify('Session stop planned');
    }),
    observedBox,
    btn('Verify stopped + receipt', () => {
      if (!saved.session) throw new Error('Plan a stop first');
      const ok = verifySessionStopped(proofBox.value, observedBox.value);
      if (!ok) { show(['Not proven stopped: the service text does not show the expected proof unnegated.']); return; }
      const r = sessionReceipt(saved.session, Date.now());
      show([`Proven stopped. ${r.minutesEarly} min before the cliff; overage ${r.overageCost == null ? 'unknown (no rate given)' : `$${r.overageCost}`}; idle fees after an in-app stop are not included.`]);
    }),
    out);
}
