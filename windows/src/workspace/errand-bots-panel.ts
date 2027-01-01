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
  recordSale, sessionReceipt, startPriceWatch, startRefundCase,
  type PriceWatch, type RefundCase, type SessionStopPlan,
} from './errand-bots';

const KEY = 'anf-errand-bots-v1';
interface Saved { watch?: PriceWatch; refund?: RefundCase; session?: SessionStopPlan }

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
  const rateBox = h('input', { class: 'review-input', 'aria-label': 'Rate per hour after free window', placeholder: 'Rate $/hour after (e.g. 3)', inputmode: 'decimal' });

  const btn = (label: string, fn: () => void) =>
    h('button', { class: 'review-btn', type: 'button', onclick: () => { try { fn(); } catch (e) { show([String((e as Error).message)]); } } }, label);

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
        `Watching list price ${w.listPrice ? `$${w.listPrice.toLocaleString('en-US')}` : '(unknown)'}.`]);
      notify('Price watch saved');
    }),
    soldBox,
    btn('Record sold price', () => {
      if (!saved.watch) throw new Error('Start a watch first');
      const r = recordSale(saved.watch, Number(soldBox.value.replace(/[^0-9.]/g, '')));
      persist();
      show([`List ${r.listPrice ?? '?'} → sold ${r.soldPrice}; delta ${r.delta ?? '?'} (${r.deltaPct ?? '?'}%)`]);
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
    h('h4', { text: 'Timed session stopper' }), serviceBox, freeBox, rateBox,
    btn('Plan stop before free window ends', () => {
      saved.session = planSessionStop(serviceBox.value.trim() || 'session', Date.now(),
        Number(freeBox.value), Number(rateBox.value) || 0);
      persist();
      const p = saved.session;
      show([`Stop at ${new Date(p.stopAt).toLocaleString()} (5 min before the ${new Date(p.cliffAt).toLocaleString()} cliff).`,
        p.warning]);
      notify('Session stop planned');
    }),
    btn('Receipt: stopped now', () => {
      if (!saved.session) throw new Error('Plan a stop first');
      const r = sessionReceipt(saved.session, Date.now());
      show([`Stopped ${r.minutesEarly} min before the cliff; overage cost $${r.overageCost}.`]);
    }),
    out);
}
