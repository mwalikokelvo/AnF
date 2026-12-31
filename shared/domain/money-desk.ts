// Money Desk: education only, NOT financial advice. Figures claim-checked
// against official/primary sources Dec 28, 2026; source + checked date
// travel with every catalogue entry, stale (>45 days) is flagged.
// Functioning on-device: three-baskets planner over amounts/% the user
// enters themselves (never a recommended split), exact fee-drag and
// timing-miss calculators, comparison/tax table, automation checklist
// with receipt export, scam red-flag checker (verdict + report steps).
// Manual, labelled: every account, purchase, transfer and report is a
// user tap outside AnF. The desk moves no money, opens no account,
// trades nothing, calls no provider and sends nothing anywhere.
export const MONEY_CHECKED = '2026-12-28';
export const MONEY_DISCLAIMER =
  'Education only — NOT financial advice. No trading, no accounts, ' +
  'no recommendations and no personal allocation advice in this desk. ' +
  'Figures are dated snapshots; verify before any decision, and ' +
  'consider a licensed adviser (CMA-licensed in Kenya) for advice.';

export type Basket = 'kenya-bonds' | 'kenya-shares' | 'global' | 'us';
export interface MoneyEntry {
  basket: Basket; name: string; what: string; fees: string;
  tax: string; limits: string; source: string; checked: string;
}
// Catalogue: facts only, no verdicts/recommendations. Kenya entries are
// the three baskets; US entries are labelled equivalents for comparison.
export const MONEY_CATALOG: MoneyEntry[] = [
  {basket: 'kenya-bonds', name: 'Kenya Treasury bonds via CBK DhowCSD',
   what: 'Government bonds, 1–30yr tenor, interest every 6 months. ' +
     'Coupon (fixed rate printed on the bond) is not the same as yield ' +
     '(what you earn at the price you pay: pay above 100 and yield < ' +
     'coupon; below 100 and yield > coupon) and neither is after-tax ' +
     'return. Late-2026 auction rates clustered ~11.2–14.2% by issue — ' +
     'a snapshot, not a standing rate.',
   fees: 'No brokerage on primary bids via DhowCSD; secondary-market ' +
     'trades carry broker/levy costs.',
   tax: 'Interest withholding: 15% (original tenor <10yr), 10% ' +
     '(≥10yr), 0% listed infrastructure bonds (IFB, ≥3yr, tax-free).',
   limits: 'Minimum KES 50,000 non-competitive bid (competitive min ' +
     'KES 2,000,000). Not locked in: bonds list on the NSE for ' +
     'secondary sale (multiples of KES 50,000) and CBK rediscounts as ' +
     'last resort at 3% above market yield/coupon — but the sale price ' +
     'can be below what you paid if yields rose. Coupon fixed, capital ' +
     'value not.',
   source: 'https://centralbank.go.ke/treasury-bonds/',
   checked: MONEY_CHECKED},
  {basket: 'kenya-bonds', name: 'Kenya infrastructure bonds (IFB)',
   what: 'Treasury bonds funding infrastructure; Aug 2026 reopenings ' +
     'carried 11.750% / 12.667% / 12.737% coupons, tax-free, with 50% ' +
     'amortisation (≤KES 1m repaid in full at first amortisation).',
   fees: 'As Treasury bonds above.',
   tax: 'Interest exempt from withholding tax (listed IFB ≥3yr).',
   limits: 'Same KES 50,000 minimum and secondary-sale/rediscount ' +
     'routes as above; tax-free does not mean risk-free or price-fixed.',
   source: 'https://centralbank.go.ke/cbk-dhowcsd/primary-transactions/',
   checked: MONEY_CHECKED},
  {basket: 'kenya-shares', name: 'NSE shares via Ziidi Trader (M-PESA app)',
   what: 'Buy/sell NSE-listed shares (e.g. Safaricom, listed banks) ' +
     'from 1 share inside the M-PESA app; launched 10 Feb 2026. Not ' +
     'M-Shwari and not the Ziidi money-market fund (separate product).',
   fees: '1.5% brokerage commission PLUS statutory levies ' +
     '(NSE/CMA/CDSC, ~0.34% combined) ≈ 1.84% per side, charged on ' +
     'buys and sells — a round trip costs roughly 3.7% before any ' +
     'price movement.',
   tax: 'Qualifying resident dividends: 5% withholding, final tax. ' +
     'Gains on listed (CMA-licensed exchange) shares are exempt from ' +
     'capital gains tax (with carve-ins, e.g. ≥20% holdings).',
   limits: 'Nominee holding: no own CDS account, no AGM ' +
     'attendance/voting; dividends to M-PESA. Age 18+; M-PESA limits ' +
     'KES 250,000/transaction and KES 500,000/day incl. fees.',
   source: 'https://www.safaricom.co.ke/media-center-landing/terms-and-conditions/terms-and-conditions-for-the-ziidi-trader-product',
   checked: MONEY_CHECKED},
  {basket: 'kenya-shares', name: 'NSE shares via a licensed stockbroker (alternative)',
   what: 'Own CDS account through a CMA-licensed broker: AGM/voting ' +
     'rights and direct holding, in exchange for account paperwork.',
   fees: 'Broker commission is negotiated/scheduled per broker plus ' +
     'the same statutory levies — compare the all-in per-side cost ' +
     'against the ≈1.84% Ziidi figure before choosing; this desk ' +
     'names no broker.',
   tax: 'Same as Ziidi route: 5% qualifying resident dividend ' +
     'withholding; listed-share gains CGT-exempt (carve-ins apply).',
   limits: 'Verify the broker is CMA-licensed before sending money; ' +
     'never pay into a personal M-Pesa number.',
   source: 'https://www.nse.co.ke/',
   checked: MONEY_CHECKED},
  {basket: 'global', name: 'Satrix MSCI World Feeder ETF (NSE: SMWF)',
   what: 'KES-denominated feeder ETF listed on the NSE (Jul 2025) ' +
     'into an offshore MSCI World UCITS ETF: 1,249 constituents across ' +
     '23 developed markets (30 Nov 2026) — not ~13 companies. ' +
     'Accumulating: dividends reinvested inside, not paid out.',
   fees: 'TER 0.25% (1-yr to 30 Sep 2026; older sheets 0.35%), plus ' +
     'NSE dealing costs (broker/Ziidi ≈1.84%/side if bought that way) ' +
     'and bid–offer spread.',
   tax: 'Listed-security treatment as Kenyan shares; underlying ' +
     'withholding happens inside the feeder — check the current MDD ' +
     '(underlying fund name changed iShares→Amundi in 2026 sheets).',
   limits: 'Concentration named plainly: US weight 72.85% of the ' +
     'index, top-10 holdings 26.40% — "global" here is mostly the US. ' +
     'Currency and market risk remain; price can fall.',
   source: 'https://www.msci.com/documents/10199/255599/msci-world-index.pdf',
   checked: MONEY_CHECKED},
  {basket: 'global', name: 'Absa NewGold ETF (NSE: GLD) — for contrast',
   what: 'The other NSE ETF (listed 2017): ~1/100 oz gold per ' +
     'security. Gold only — not global equities, not 23 countries.',
   fees: 'Annual charge 0.30%, plus dealing costs/spread.',
   tax: 'Listed-security treatment; check current MDD.',
   limits: 'Single-commodity exposure; no dividends.',
   source: 'https://www.nse.co.ke/our-story/',
   checked: MONEY_CHECKED},
  {basket: 'us', name: 'US Treasury bills/notes/bonds (US equivalent of basket 1)',
   what: 'US government debt bought via TreasuryDirect or a broker; ' +
     'coupon vs yield vs after-tax return distinction applies the ' +
     'same way. Labelled equivalent for comparison only.',
   fees: 'No commission at TreasuryDirect; broker spreads/fees vary.',
   tax: 'Interest exempt from US state/local tax, subject to US ' +
     'federal tax; non-US holders face withholding rules — verify.',
   limits: 'USD currency risk for a KES-based saver; account ' +
     'eligibility rules apply. This desk opens nothing.',
   source: 'https://www.treasurydirect.gov/',
   checked: MONEY_CHECKED},
  {basket: 'us', name: 'US broad-market index fund/ETF (US equivalent of baskets 2–3)',
   what: 'A fund tracking a broad index (e.g. total-market or S&P 500) ' +
     'instead of picking shares; the fee-drag calculator below shows ' +
     'why the annual fee matters more than most choices.',
   fees: 'Index-fund fees are often a few tenths of a percent or ' +
     'less; active funds commonly charge far more (see SPIVA note).',
   tax: 'US dividend/capital-gains rules and non-resident withholding ' +
     'apply — verify for your situation.',
   limits: 'Still mostly-US concentration if the index is US-only; ' +
     'market risk remains.',
   source: 'https://www.spglobal.com/spdji/en/spiva/article/spiva-us',
   checked: MONEY_CHECKED},
];

export function moneyAgeDays(today?: string): number {
  const t = Date.parse((today ?? new Date().toISOString().slice(0, 10)) +
    'T00:00:00Z');
  const c = Date.parse(MONEY_CHECKED + 'T00:00:00Z');
  if (!Number.isFinite(t)) return Number.POSITIVE_INFINITY;
  return Math.floor((t - c) / 86400000);
}
export const moneyStale = (today?: string) => moneyAgeDays(today) > 45;

const fin = (v: number, name: string) => {
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new Error(`${name} must be a finite number`);
  return v;
};
const nonNeg = (v: number, name: string) => {
  fin(v, name);
  if (v < 0) throw new Error(`${name} must not be negative`);
  return v;
};

// ---- Three-baskets planner: user enters amounts/% themselves. ----
// Shows arithmetic + fee/tax assumptions only; never recommends a split.
export interface BasketInput {bonds: number; shares: number; global: number}
export interface BasketPlan {
  total: number; rows: {basket: string; amount: number; pct: number;
    assumption: string}[]; warnings: string[]; note: string;
}
export function planBaskets(input: BasketInput): BasketPlan {
  const bonds = nonNeg(input.bonds, 'bonds amount');
  const shares = nonNeg(input.shares, 'shares amount');
  const global = nonNeg(input.global, 'global amount');
  const total = bonds + shares + global;
  if (total <= 0) throw new Error('enter an amount in at least one basket');
  const warnings: string[] = [];
  if (bonds > 0 && bonds < 50000)
    warnings.push('Bond amount is below the KES 50,000 non-competitive ' +
      'minimum for DhowCSD primary bids.');
  if (shares > 0)
    warnings.push('Share dealing via Ziidi costs ≈1.84%/side ' +
      '(1.5% + levies); small frequent trades pay that repeatedly.');
  if (global > 0)
    warnings.push('SMWF is 72.85% US by index weight — global in name, ' +
      'mostly-US in fact; TER 0.25% plus dealing costs.');
  const row = (basket: string, amount: number, assumption: string) =>
    ({basket, amount, pct: Math.round(amount / total * 10000) / 100,
      assumption});
  return {total, warnings,
    rows: [
      row('Kenya gov bonds (DhowCSD)', bonds,
        'Coupon ≠ yield ≠ after-tax; WHT 15% <10yr / 10% ≥10yr / 0% IFB; ' +
        'secondary sale possible, price can be below purchase.'),
      row('Kenyan shares (NSE)', shares,
        'Ziidi ≈1.84%/side nominee (no AGM/vote) or broker with own ' +
        'CDS; dividend WHT 5% qualifying resident; listed gains CGT-exempt.'),
      row('Global (SMWF)', global,
        '1,249 constituents, 23 developed markets, TER 0.25%, US 72.85%; ' +
        'dealing costs extra.'),
    ],
    note: 'Your amounts, your split — this planner does arithmetic and ' +
      'names assumptions. It does not recommend any split. ' +
      MONEY_DISCLAIMER};
}

// ---- Fee-drag calculator (exact, both conventions labelled) ----
export interface FeeDragInput {
  principal: number; grossPct: number; years: number;
  feeAPct: number; feeBPct: number; monthly?: number;
}
export interface FeeDragResult {
  convention: string; a: number; b: number; noFee: number;
  difference: number; contributed: number; note: string;
}
function grow(p: number, gross: number, fee: number, years: number,
  monthly: number, convention: 'net' | 'assets'): number {
  // Monthly contributions land at each month-end; annual growth applied
  // monthly at the equivalent monthly rate so lump-sum exact figures
  // (monthly = 0) match the annual closed form exactly.
  const annual = convention === 'net'
    ? 1 + (gross - fee) / 100
    : (1 + gross / 100) * (1 - fee / 100);
  if (annual <= 0) throw new Error('net growth factor must be positive; ' +
    'fee at or above gross return wipes out growth in this model');
  const m = Math.pow(annual, 1 / 12);
  let bal = p;
  for (let i = 0; i < years * 12; i++) bal = bal * m + monthly;
  if (!Number.isFinite(bal))
    throw new Error('result overflowed — use smaller inputs');
  return Math.round(bal);
}
export function feeDrag(input: FeeDragInput,
  convention: 'net' | 'assets' = 'net'): FeeDragResult {
  const p = nonNeg(input.principal, 'principal');
  const gross = fin(input.grossPct, 'gross return %');
  const years = fin(input.years, 'years');
  if (!Number.isInteger(years) || years < 0 || years > 100)
    throw new Error('years must be a whole number 0–100');
  const feeA = nonNeg(input.feeAPct, 'fee A %');
  const feeB = nonNeg(input.feeBPct, 'fee B %');
  const monthly = nonNeg(input.monthly ?? 0, 'monthly contribution');
  if (p === 0 && monthly === 0)
    throw new Error('enter a principal or a monthly contribution');
  const a = grow(p, gross, feeA, years, monthly, convention);
  const b = grow(p, gross, feeB, years, monthly, convention);
  const noFee = grow(p, gross, 0, years, monthly, convention);
  return {
    convention: convention === 'net'
      ? 'net return = gross − fee each year (default; the convention ' +
        'behind 100,000 at 12% gross, 20y: 2.5% fee → 614,161, ' +
        '0.3% fee → 914,247)'
      : 'fee charged as % of assets after each year\u2019s growth ' +
        '(closer to how a TER accrues on NAV; same inputs → ' +
        '581,370 / 908,372)',
    a, b, noFee, difference: b - a,
    contributed: p + monthly * 12 * years,
    note: 'Illustration only: constant gross return every year, no ' +
      'tax, no dealing/initial fees; monthly contributions land at each ' +
      'month-end. It proves fee compounding, not ' +
      'that the gross return is available. ' + MONEY_DISCLAIMER};
}

// ---- Timing-miss simulator: NASI actual sequence 2022–2025 ----
export const NASI_YEARS = [
  {year: 2022, pct: -23.42}, {year: 2023, pct: -27.7},
  {year: 2024, pct: 34.06}, {year: 2025, pct: 51.10},
] as const;
export interface TimingResult {
  start: number; stayedIn: number; compoundPct: number;
  missedBest: number; missedWorst: number; bestYear: number;
  worstYear: number; note: string;
}
export function timingMiss(start = 100000): TimingResult {
  nonNeg(start, 'starting amount');
  if (start === 0) throw new Error('starting amount must be above zero');
  const factor = NASI_YEARS.reduce((f, y) => f * (1 + y.pct / 100), 1);
  const best = NASI_YEARS.reduce((m, y) => y.pct > m.pct ? y : m);
  const worst = NASI_YEARS.reduce((m, y) => y.pct < m.pct ? y : m);
  const stayedIn = Math.round(start * factor);
  return {start, stayedIn,
    compoundPct: Math.round((factor - 1) * 1000) / 10,
    missedBest: Math.round(start * factor / (1 + best.pct / 100)),
    missedWorst: Math.round(start * factor / (1 + worst.pct / 100)),
    bestYear: best.year, worstYear: worst.year,
    note: 'NASI (Nairobi All Share) price index, KES, calendar years ' +
      '2022–2025: −23.42%, −27.7%, +34.06%, +51.10% compound to about ' +
      '+12.1% over four years from index levels (186.58/166.46; the ' +
      'rounded yearly percentages compound to 12.2%) — the rebound ' +
      'did not double money from ' +
      'end-2021. Price only: dividends excluded, dealing costs/tax ' +
      'excluded, so a holder\u2019s total return differed. Missing ' +
      'the best year and missing the worst year are both shown; ' +
      'nobody is promised either. SPIVA context, narrowly: 78.8% of ' +
      'US active large-cap funds underperformed the S&P 500 in ' +
      'calendar 2025 (92.9% over 20 years) — US large-cap only, not ' +
      'all funds, not Kenya. ' + MONEY_DISCLAIMER};
}

// ---- Comparison table (assumptions labelled) ----
export interface CompareRow {basket: string; returnsFrom: string;
  costs: string; taxKenya: string; risks: string}
export const COMPARISON: CompareRow[] = [
  {basket: 'Kenya gov bonds',
   returnsFrom: 'Coupon interest every 6 months; price moves if sold early',
   costs: 'No primary-bid brokerage via DhowCSD; secondary costs apply',
   taxKenya: 'WHT 15% (<10yr) / 10% (≥10yr) / 0% IFB',
   risks: 'Inflation above coupon, price fall if yields rise, KES'},
  {basket: 'Kenyan shares',
   returnsFrom: 'Dividends + price change; NASI fell two years then ' +
     'rose two (see simulator)',
   costs: 'Ziidi ≈1.84%/side nominee, or broker commission + levies',
   taxKenya: 'Dividend WHT 5% qualifying resident; listed gains CGT-exempt',
   risks: 'Single-company and single-country concentration, liquidity'},
  {basket: 'Global feeder (SMWF)',
   returnsFrom: '1,249 companies, 23 developed markets, dividends ' +
     'reinvested inside',
   costs: 'TER 0.25% + NSE dealing costs + spread',
   taxKenya: 'Listed-security treatment; withholding inside feeder',
   risks: 'US 72.85% concentration, currency, global market falls'},
  {basket: 'Unit trusts (for contrast)',
   returnsFrom: 'Pooled fund unit price, net of fund fees',
   costs: 'Kenyan equity funds mostly ~2%/yr management fee, some ' +
     'above 3% all-in, initial fees can add',
   taxKenya: 'Registered unit trust exempt itself; WHT inside/on ' +
     'distributions, deemed tax-paid to the holder',
   risks: 'Fee drag (see calculator); Aug 2026 equity funds averaged ' +
     '+16.6% YTD vs bourse +26% (index unnamed in report — treat ' +
     'as reported, not like-for-like)'},
];

// ---- Automation checklist (functioning state + receipt) ----
export interface ChecklistStep {id: string; title: string; detail: string}
export const AUTOMATION_STEPS: ChecklistStep[] = [
  {id: 'emergency-first', title: 'Emergency fund first (education)',
   detail: 'Before investing lessons apply, an emergency cushion in an ' +
     'accessible account is the usual first step taught — amount is ' +
     'your decision, this desk sets no target for you.'},
  {id: 'start-small', title: 'Start small',
   detail: 'A small first amount teaches the mechanics (fees, ' +
     'statements, tax withheld) while mistakes are cheap.'},
  {id: 'boring', title: 'Keep it boring',
   detail: 'Broad, low-fee, diversified exposure is the boring ' +
     'baseline the fee/timing calculators above illustrate; excitement ' +
     'is usually a fee or a scam in disguise.'},
  {id: 'payday', title: 'Automate on payday',
   detail: 'A standing instruction the day after payday moves money ' +
     'before spending does — set it up yourself at your bank/broker; ' +
     'AnF moves nothing.'},
  {id: 'review', title: 'Review on a schedule, not on headlines',
   detail: 'A fixed review date (e.g. twice a year) beats reacting to ' +
     'daily prices or Telegram tips.'},
  {id: 'records', title: 'Keep records',
   detail: 'Save statements, contract notes and tax certificates; ' +
     'export the receipt below as your checklist record.'},
];
export function checklistReceipt(done: Record<string, boolean>): string {
  const lines = AUTOMATION_STEPS.map((s) =>
    `${done[s.id] ? '[x]' : '[ ]'} ${s.title} — ${s.detail}`);
  const n = AUTOMATION_STEPS.filter((s) => done[s.id]).length;
  return ['Money Desk automation checklist receipt',
    `Checked figures: ${MONEY_CHECKED}` +
      (moneyStale() ? ' (STALE >45 days — verify)' : ''),
    ...lines, `Done: ${n}/${AUTOMATION_STEPS.length}`,
    'Manual, labelled: every account, standing instruction and ' +
      'purchase is your own tap outside AnF. Nothing was sent, ' +
      'moved or opened by this desk.', MONEY_DISCLAIMER].join('\n');
}

// ---- Scam / Telegram guard (checker only, never sends anything) ----
export interface ScamFlags {
  guaranteedReturns: boolean; tipsterChat: boolean;
  personalMpesa: boolean; urgency: boolean; unlicensed: boolean;
  secrecy: boolean;
}
export interface ScamVerdict {level: 'stop' | 'caution' | 'no-flags';
  flags: string[]; verdict: string; steps: string[]}
export function scamCheck(f: ScamFlags): ScamVerdict {
  const flags: string[] = [];
  if (f.guaranteedReturns) flags.push('guaranteed/high fixed returns promised');
  if (f.tipsterChat) flags.push('Telegram/WhatsApp tipster or "signal" group');
  if (f.personalMpesa) flags.push('asked to send money to a personal M-Pesa number');
  if (f.urgency) flags.push('urgency / "slots closing" pressure');
  if (f.unlicensed) flags.push('not verifiably CMA-licensed');
  if (f.secrecy) flags.push('secrecy / "don\u2019t tell your bank/family"');
  const steps = [
    'Do not send money while checking. A real firm survives a pause.',
    'Verify licensing yourself: check the firm/person on the CMA ' +
      '(Capital Markets Authority, Kenya) licensed-entities list and ' +
      'the NSE member list — typed by you, not via their link.',
    'Call the firm on a number from its official site/statement, ' +
      'never the number in the chat.',
    'Report suspected fraud to CMA and, for listed-market abuse, ' +
      'the NSE; keep screenshots, numbers and transaction codes. ' +
      'Reporting is your tap — this desk sends nothing.',
    'If money already went to a personal M-Pesa number, contact ' +
      'Safaricom and your bank immediately and report to police/DCI.',
  ];
  if (f.personalMpesa || f.guaranteedReturns || flags.length >= 3)
    return {level: 'stop', flags, steps,
      verdict: 'STOP — classic scam pattern. Guaranteed returns do ' +
        'not exist in markets, and legitimate firms do not collect ' +
        'investments into personal M-Pesa numbers.'};
  if (flags.length > 0)
    return {level: 'caution', flags, steps,
      verdict: 'CAUTION — red flags present. Verify licensing and ' +
        'identity independently before any money moves.'};
  return {level: 'no-flags', flags, steps,
    verdict: 'No red flags ticked — that is not a safety guarantee. ' +
      'Still verify CMA licensing yourself before sending money.'};
}

// ---- Stewardship note (interpretation open) ----
export const STEWARDSHIP_NOTE =
  'Matthew 25:14–30 (Parable of the Talents): money entrusted, put to ' +
  'work by two servants, buried by a third who is rebuked; the master ' +
  'mentions bankers and interest. Read as stewardship, diligence vs ' +
  'fearful inaction, and accountability — interpretation is open and ' +
  'this desk takes no side. It names no asset class, fee or product, ' +
  'guarantees no return, and endorses nothing sold anywhere.';

// Copy guard: desk copy must never slip into advice/recommendation.
export const ADVICE_BANNED = [
  /you should (invest|buy|sell|put)/i, /we recommend/i,
  /recommended split/i, /best investment/i, /guaranteed \d/i,
];
export function adviceGuard(texts: string[]): string[] {
  return texts.filter((t) => ADVICE_BANNED.some((r) => r.test(t)));
}
export function moneyReceipt(plan: BasketPlan, fee: FeeDragResult,
  done: Record<string, boolean>): string {
  return ['Money Desk receipt', `Checked: ${MONEY_CHECKED}` +
    (moneyStale() ? ' (STALE >45 days — verify figures)' : ''),
    `Baskets (your amounts): total ${plan.total}; ` +
      plan.rows.map((r) => `${r.basket} ${r.amount} (${r.pct}%)`).join('; '),
    `Fee drag (${fee.convention}): A=${fee.a} B=${fee.b} ` +
      `no-fee=${fee.noFee} difference=${fee.difference}`,
    checklistReceipt(done), STEWARDSHIP_NOTE, MONEY_DISCLAIMER,
    'No money moved, no account opened, nothing sent.'].join('\n');
}
