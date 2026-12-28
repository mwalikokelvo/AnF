import {h} from '../views/dom';
import {
  AUTOMATION_STEPS, COMPARISON, MONEY_CATALOG, MONEY_CHECKED,
  MONEY_DISCLAIMER, STEWARDSHIP_NOTE, checklistReceipt, feeDrag,
  moneyAgeDays, moneyReceipt, planBaskets, scamCheck, timingMiss,
  type ScamFlags,
} from '../../../shared/domain/money-desk';

// Money Desk panel. Education only — NOT financial advice (labelled in
// the UI, first line). Planner/calculators/checklist/scam checker run
// on this device over figures checked 2026-12-28. Every account,
// purchase, transfer and report is a user tap outside AnF, labelled
// manual; the desk trades nothing and sends nothing.
export function createMoneyDeskPanel() {
  const num = (label: string, value: string) => {
    const input = h('input', {type: 'number', value, min: '0',
      'aria-label': label});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => Number(input.value)};
  };
  const check = (label: string) => {
    const input = h('input', {type: 'checkbox', 'aria-label': label});
    return {input, el: h('label', {}, `${label} `, input),
      v: () => input.checked};
  };
  const pre = () => h('pre',
    {style: 'white-space:pre-wrap;overflow-wrap:anywhere',
     'aria-live': 'polite'});
  const section = (title: string, honesty: string, ...kids: Node[]) =>
    h('details', {}, h('summary', {text: title}),
      h('p', {class: 'hint', text: honesty}), ...kids);
  const wire = (els: {input: HTMLElement}[], fn: () => void) => {
    for (const e of els) e.input.addEventListener('input', fn);
    fn();
  };

  // Three-baskets planner (user amounts, never a recommended split).
  const bonds = num('Bonds amount KES', '50000');
  const shares = num('Shares amount KES', '20000');
  const globalAmt = num('Global amount KES', '30000');
  const planOut = pre();
  const plan = () => planBaskets({bonds: bonds.v(), shares: shares.v(),
    global: globalAmt.v()});
  wire([bonds, shares, globalAmt], () => {
    try {
      const p = plan();
      planOut.textContent = [`Total ${p.total}`,
        ...p.rows.map((r) => `${r.basket}: ${r.amount} (${r.pct}%) — ` +
          r.assumption),
        ...p.warnings.map((w) => `Note: ${w}`), p.note].join('\n');
    } catch (e) {
      planOut.textContent = `Cannot plan: ${(e as Error).message}`;
    }
  });

  // Fee-drag calculator, both conventions labelled.
  const principal = num('Principal', '100000');
  const gross = num('Gross return %/yr', '12');
  const years = num('Years', '20');
  const feeA = num('Fee A %/yr', '2.5');
  const feeB = num('Fee B %/yr', '0.3');
  const monthly = num('Monthly contribution', '0');
  const assetsConv = check('Fee-on-assets convention');
  const feeOut = pre();
  const fee = () => feeDrag({principal: principal.v(),
    grossPct: gross.v(), years: years.v(), feeAPct: feeA.v(),
    feeBPct: feeB.v(), monthly: monthly.v()},
    assetsConv.v() ? 'assets' : 'net');
  wire([principal, gross, years, feeA, feeB, monthly, assetsConv], () => {
    try {
      const f = fee();
      feeOut.textContent = [
        `Convention: ${f.convention}`,
        `Fee A ends at ${f.a}; fee B ends at ${f.b}; no fee ${f.noFee}; ` +
          `difference B−A = ${f.difference}; contributed ${f.contributed}.`,
        f.note].join('\n');
    } catch (e) {
      feeOut.textContent = `Cannot calculate: ${(e as Error).message}`;
    }
  });

  // Timing-miss simulator (NASI 2022–2025 actual sequence).
  const timingStart = num('Timing start amount', '100000');
  const timingOut = pre();
  wire([timingStart], () => {
    try {
      const t = timingMiss(timingStart.v());
      timingOut.textContent =
        `Stayed in: ${t.start} → ${t.stayedIn} (${t.compoundPct}% ` +
        `compound, 4 years). Missed best year (${t.bestYear}): ` +
        `${t.missedBest}. Missed worst year (${t.worstYear}): ` +
        `${t.missedWorst}.\n${t.note}`;
    } catch (e) {
      timingOut.textContent = `Cannot simulate: ${(e as Error).message}`;
    }
  });

  // Automation checklist with persisted-on-device state + receipt.
  const KEY = 'anf_money_desk_checklist';
  let done: Record<string, boolean> = {};
  try { const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      done = parsed; }
  catch { done = {}; }
  const stepEls = AUTOMATION_STEPS.map((s) => {
    const c = check(s.title);
    c.input.checked = !!done[s.id];
    c.input.addEventListener('change', () => {
      done[s.id] = c.v();
      try { localStorage.setItem(KEY, JSON.stringify(done)); }
      catch { /* storage unavailable: state stays for this session */ }
      renderChecklist();
    });
    return {s, c, el: h('div', {}, c.el,
      h('p', {class: 'hint', text: s.detail}))};
  });
  const checklistOut = pre();
  const renderChecklist = () => {
    checklistOut.textContent = checklistReceipt(done);
  };
  renderChecklist();

  // Scam / Telegram guard.
  const scamBoxes: [keyof ScamFlags, string][] = [
    ['guaranteedReturns', 'Guaranteed returns promised'],
    ['tipsterChat', 'Telegram/WhatsApp tipster'],
    ['personalMpesa', 'Send to personal M-Pesa'],
    ['urgency', 'Urgency pressure'],
    ['unlicensed', 'Not verifiably CMA-licensed'],
    ['secrecy', 'Secrecy demanded'],
  ];
  const scamEls = scamBoxes.map(([k, label]) => ({k, c: check(label)}));
  const scamOut = pre();
  wire(scamEls.map((s) => s.c), () => {
    const flags = Object.fromEntries(
      scamEls.map((s) => [s.k, s.c.v()])) as unknown as ScamFlags;
    const v = scamCheck(flags);
    scamOut.textContent = [v.verdict,
      ...(v.flags.length ? [`Flags: ${v.flags.join('; ')}`] : []),
      'Steps:', ...v.steps.map((s, i) => `${i + 1}. ${s}`),
      'This checker sends nothing anywhere.'].join('\n');
  });

  const download = h('button',
    {type: 'button', text: 'Download receipt'});
  download.addEventListener('click', () => {
    let text: string;
    try { text = moneyReceipt(plan(), fee(), done); }
    catch (e) { text = `Receipt unavailable: ${(e as Error).message}\n` +
      checklistReceipt(done); }
    const url = URL.createObjectURL(
      new Blob([text], {type: 'text/plain'}));
    const a = h('a', {href: url, download: 'money-desk-receipt.txt'});
    document.body.append(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  });

  const catalogue = section(
    `Catalogue — ${MONEY_CATALOG.length} entries, checked ${MONEY_CHECKED}` +
      (moneyAgeDays() > 45 ? ' (STALE >45 days — verify)' : ''),
    'Facts with source + checked date; no verdicts, no recommendations.',
    ...MONEY_CATALOG.map((e) => h('p', {class: 'hint'},
      `${e.basket} · ${e.name}: ${e.what} Fees: ${e.fees} Tax: ${e.tax} ` +
      `Limits: ${e.limits} Source: ${e.source} (checked ${e.checked})`)));
  const comparison = section('Bond / share / global comparison',
    'Assumptions labelled per row; Kenya tax as checked Dec 28, 2026.',
    ...COMPARISON.map((r) => h('p', {class: 'hint'},
      `${r.basket}: returns from ${r.returnsFrom}. Costs: ${r.costs}. ` +
      `Kenya tax: ${r.taxKenya}. Risks: ${r.risks}.`)));

  return h('section', {class: 'money-desk-panel'},
    h('h3', {text: 'Money Desk — Kenya/US money education'}),
    h('p', {class: 'hint', text: MONEY_DISCLAIMER}),
    h('p', {class: 'hint', text:
      'Functioning on-device: three-baskets planner (your amounts), ' +
      'fee-drag and timing-miss calculators, comparison table, ' +
      'automation checklist, scam checker, receipt download. Manual, ' +
      'labelled: accounts, purchases, transfers and reports are your ' +
      'taps outside AnF.'}),
    section('Three baskets planner (Kenya bonds / Kenyan shares / global)',
      'You enter amounts yourself; the planner shows arithmetic and ' +
      'fee/tax assumptions and never recommends a split.',
      bonds.el, shares.el, globalAmt.el, planOut),
    section('Fee-drag calculator',
      'Exact math, both fee conventions labelled; constant-return ' +
      'illustration, not a promise.',
      principal.el, gross.el, years.el, feeA.el, feeB.el, monthly.el,
      assetsConv.el, feeOut),
    section('Timing-miss simulator (NASI 2022–2025)',
      'Actual NASI price-index sequence; dividends/costs excluded.',
      timingStart.el, timingOut),
    comparison,
    section('Automation checklist',
      'Education steps; ticks persist on this device, receipt exports.',
      ...stepEls.map((s) => s.el), checklistOut),
    section('Scam / Telegram guard',
      'Tick what you were offered; verdict + CMA/NSE report steps. ' +
      'Never sends anything.',
      ...scamEls.map((s) => s.c.el), scamOut),
    section('Stewardship note (Matthew 25)',
      'Interpretation open; no product endorsement.',
      h('p', {class: 'hint', text: STEWARDSHIP_NOTE})),
    catalogue, download);
}
