import {h} from '../views/dom';
import {
  DEFAULT_RULES, STACK_CATALOG, STACK_CHECKED, STACK_OURS, STACK_PLAN,
  pickStack, stackAgeDays, stackCost, stackReceipt, type StackRules,
} from '../../../shared/domain/stack-desk';

// Stack Desk panel. Picker + cost math run on this device over
// figures checked 2026-12-28. Signups, domains, payments and
// deploys are user taps, labelled manual — nothing is created here.
export function createStackDeskPanel() {
  const num = (label: string, value: string) => {
    const input = h('input', {type: 'number', value, min: '0',
      'aria-label': label});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => Number(input.value) || 0};
  };
  const check = (label: string, on: boolean) => {
    const input = h('input', {type: 'checkbox', 'aria-label': label});
    input.checked = on;
    return {input, el: h('label', {}, `${label} `, input),
      v: () => input.checked};
  };
  const out = h('pre', {style: 'white-space:pre-wrap;overflow-wrap:anywhere',
    'aria-live': 'polite'});
  const noSpend = check('No-spend', DEFAULT_RULES.noSpend);
  const trackerFree = check('Tracker-free', DEFAULT_RULES.trackerFree);
  const localFirst = check('Local-first', DEFAULT_RULES.localFirst);
  const noCard = check('No card', DEFAULT_RULES.noCard);
  const noPause = check('No pause', DEFAULT_RULES.noPause);
  const stored = num('Stored GB', '50');
  const egress = num('Egress GB/mo', '500');
  const mau = num('Monthly users', '1000');
  const emails = num('Emails/mo', '3000');
  const emailsDay = num('Peak emails/day', '100');
  const events = num('Events/mo', '100000');
  const price = num('Sale price $', '5');
  const sales = num('Sales/mo', '20');
  const reads = num('Read ops (millions/mo)', '10');
  const writes = num('Write ops (millions/mo)', '1');
  const intl = check('International sales', false);
  const rules = (): StackRules => ({noSpend: noSpend.v(),
    trackerFree: trackerFree.v(), localFirst: localFirst.v(),
    noCard: noCard.v(), noPause: noPause.v()});
  const input = () => ({storedGb: stored.v(), egressGbMonth: egress.v(),
    mau: mau.v(), emailsMonth: emails.v(), emailsDayPeak: emailsDay.v(),
    eventsMonth: events.v(), salePrice: price.v(), salesMonth: sales.v(),
    readOpsMillions: reads.v(), writeOpsMillions: writes.v(),
    international: intl.v()});
  const render = () => {
    try {
      const picks = pickStack(rules());
      const lines: string[] = [];
      for (const [cat, rows] of Object.entries(picks)) {
        lines.push(`${cat}:`);
        for (const r of rows) {
          lines.push(`  ${r.passes ? 'PASS' : 'blocked'} ${r.name} ` +
            `(${r.tier}, ${r.verdict})` +
            (r.blockedBy.length ? ` — ${r.blockedBy.join('; ')}` : ''));
        }
      }
      lines.push('', JSON.stringify(stackCost(input()), null, 2));
      out.textContent = lines.join('\n');
    } catch (e) {
      out.textContent = `Cannot calculate: ${(e as Error).message}`;
    }
  };
  const els = [noSpend, trackerFree, localFirst, noCard, noPause,
    stored, egress, mau, emails, emailsDay, events, price, sales,
    reads, writes, intl];
  for (const f of els) f.input.addEventListener('input', render);
  const catalogue = h('details', {},
    h('summary', {text: `Catalogue — 24 picks, checked ${STACK_CHECKED}` +
      (stackAgeDays() > 45 ? ' (STALE)' : '')}),
    ...STACK_CATALOG.map((e) => h('p', {class: 'hint'},
      `${e.cat} · ${e.tier} · ${e.name} (${e.verdict}): ${e.free}. ` +
      `Paid: ${e.paid}. ${e.note} Source: ${e.source}`)));
  const ours = h('details', {},
    h('summary', {text: 'Ours today + Cloudflare consolidation plan'}),
    ...STACK_OURS.map((o) => h('p', {class: 'hint'},
      `${o.area}: ${o.ours} → ${o.move}`)),
    ...STACK_PLAN.map((s) => h('p', {class: 'hint'},
      `Plan: ${s.step} [${s.tap}] — ${s.why}`)));
  const download = h('button', {type: 'button', text: 'Download receipt'});
  download.addEventListener('click', () => {
    try {
      const url = URL.createObjectURL(new Blob(
        [stackReceipt(rules(), input())], {type: 'text/plain'}));
      const a = h('a', {href: url, download: 'stack-desk-receipt.txt'});
      document.body.append(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      out.textContent = `Cannot download: ${(e as Error).message}`;
    }
  });
  render();
  return h('section', {class: 'stack-desk-panel'},
    h('h3', {text: 'Stack Desk — good / better / best under house rules'}),
    h('p', {class: 'hint', text: 'Picker and cost math run here. ' +
      'Manual, labelled: signups, domain purchase, payment accounts ' +
      'and deploys are your taps — the desk creates no accounts.'}),
    ...els.map((f) => f.el), out, download, catalogue, ours);
}
