// Stack Desk: good/better/best platform picks under house rules.
// Figures checked against official pricing/docs Dec 28, 2026; source
// + checked date travel with every entry, stale (>45 days) flagged.
// Functioning: rule-filtered picker, egress/MAU/email/event/fee cost
// calculator, ours-map, Cloudflare consolidation plan. Manual,
// labelled: signups, domains, payments, deploys are user taps; the
// desk creates no accounts and calls no provider.
export const STACK_CHECKED = '2026-12-28';
export type StackVerdict = 'adopt' | 'consider' | 'skip';
export interface StackEntry {cat: string; tier: string; name: string;
  verdict: StackVerdict; free: string; paid: string; source: string;
  note: string; free_permanent: boolean; card_free: boolean | null;
  tracker: boolean; local_first: boolean; pauses: boolean}
export const STACK_CATALOG: StackEntry[] = [
 {
  "cat": "deployment",
  "tier": "good",
  "name": "AWS Amplify",
  "verdict": "skip",
  "free": "Basic $0: 25 apps, 1M CDN requests, 100 GB transfer",
  "paid": "Pro $20/mo",
  "source": "https://aws.amazon.com/amplify/pricing",
  "note": "Backend pauses after 7 idle days; legacy hosting free 12 mo only; connected AWS services bill separately.",
  "free_permanent": false,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": true
 },
 {
  "cat": "deployment",
  "tier": "better",
  "name": "Vercel",
  "verdict": "consider",
  "free": "Hobby $0: 100 GB transfer, 1M invocations, 1 seat",
  "paid": "Pro $20/mo",
  "source": "https://vercel.com/pricing",
  "note": "Personal/non-commercial only \u2014 tip-linked sites risk breach; over cap = unavailable, cannot buy extra. Ours: an-f + anf-spanish here, storage meter hit 100% Dec 23.",
  "free_permanent": true,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "deployment",
  "tier": "best",
  "name": "Cloudflare Pages/Workers",
  "verdict": "adopt",
  "free": "Pages static free+unlimited, 500 builds/mo; Workers 100k req/day, 10 ms CPU",
  "paid": "Workers Paid $5/mo",
  "source": "https://developers.cloudflare.com/pages/platform/limits",
  "note": "No bandwidth/egress meter. Ours: KevoRoom relay Worker already runs here. Static sites belong here, not Vercel.",
  "free_permanent": true,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "database",
  "tier": "good",
  "name": "AWS RDS",
  "verdict": "skip",
  "free": "No permanent free DB; $100+$100 credits, Free plan closes within 6 months",
  "paid": "Pay-as-you-go after credits",
  "source": "https://aws.amazon.com/rds/free",
  "note": "Credits, not a free tier; idle instance burns them 24/7; account closes when credits end.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "database",
  "tier": "better",
  "name": "Neon",
  "verdict": "adopt",
  "free": "$0 no card, no time limit: 100 CU-hrs/project/mo, 1 GB/project, 5 GB egress",
  "paid": "Launch pay-as-you-use $0.106/CU-hr, no minimum",
  "source": "https://neon.com/pricing",
  "note": "Scales to zero, wakes on query, never pause-deletes. Best hosted Postgres under no-spend \u2014 only if Postgres is ever needed; D1/SQLite covers ours today.",
  "free_permanent": true,
  "card_free": true,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "database",
  "tier": "best",
  "name": "Supabase",
  "verdict": "consider",
  "free": "$0: 2 active projects, 500 MB DB, 50k MAU, 5 GB egress, 1 GB storage",
  "paid": "Pro from $25/mo/org",
  "source": "https://supabase.com/pricing",
  "note": "Free projects pause after 1 week low activity; no auto backups; 2-project cap tight for 4 apps. DB+login+storage bundle is real but pause hurts quiet private apps.",
  "free_permanent": true,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": true
 },
 {
  "cat": "domains",
  "tier": "good",
  "name": "GoDaddy",
  "verdict": "skip",
  "free": "No free tier; $0.01 .com only with 3-year purchase",
  "paid": ".com renewal $23.19/yr incl ICANN",
  "source": "https://www.godaddy.com/resources/skills/how-much-domain-name-cost",
  "note": "Renewal markup is the product; worst renewal checked.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "domains",
  "tier": "better",
  "name": "Namecheap",
  "verdict": "consider",
  "free": "No free tier; privacy free for life",
  "paid": ".com renewal $20.18/yr incl ICANN",
  "source": "https://www.namecheap.com/domains/",
  "note": "Renewal still above first year; ~$3/yr cheaper than GoDaddy.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "domains",
  "tier": "best",
  "name": "Cloudflare Registrar",
  "verdict": "adopt",
  "free": "No free domains; WHOIS redaction + DNS included",
  "paid": "Registry + ICANN at cost, no markup",
  "source": "https://www.cloudflare.com/pg/registrar-domain-registration/",
  "note": "At-cost claim true. Must use Cloudflare nameservers; 400+ TLDs; 60-day locks. Any domain is recurring spend = user tap.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "storage",
  "tier": "good",
  "name": "AWS S3",
  "verdict": "skip",
  "free": "No permanent free storage; 100 GB/mo data-out free aggregated",
  "paid": "$0.023/GB-mo; egress $0.09/GB after 100 GB",
  "source": "https://aws.amazon.com/s3/pricing/",
  "note": "Egress is the bill: 1 TB out about $83, ~3.5x storage cost.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "storage",
  "tier": "better",
  "name": "Backblaze B2",
  "verdict": "consider",
  "free": "First 10 GB always free; egress free to 3x stored, unlimited via CDN partners",
  "paid": "$6.95/TB-mo; egress over 3x $0.01/GB",
  "source": "https://www.backblaze.com/blog/backblaze-pricing-and-product-updates/",
  "note": "Good backup target; free egress capped at 3x stored unless via partner CDN incl Cloudflare.",
  "free_permanent": true,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "storage",
  "tier": "best",
  "name": "Cloudflare R2",
  "verdict": "adopt",
  "free": "10 GB-mo + 1M write + 10M read ops monthly, egress $0",
  "paid": "Storage $0.015/GB-mo (rises $0.0185 Jan 1 2027); ops billed after free",
  "source": "https://developers.cloudflare.com/r2/pricing/",
  "note": "Zero-egress claim true both classes. Operations are the bill: Class A $4.50/M, Class B $0.36/M after free. Release/pack hosting candidate.",
  "free_permanent": true,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "logins",
  "tier": "good",
  "name": "Auth0",
  "verdict": "skip",
  "free": "$0 to 25,000 MAU, no card; 1-day logs",
  "paid": "Essentials $35/mo but only to 500 MAU",
  "source": "https://auth0.com/pricing",
  "note": "Paid tiers recount from 500 MAU \u2014 upgrade trap. Hosted identity, not local-first.",
  "free_permanent": true,
  "card_free": true,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "logins",
  "tier": "better",
  "name": "Better Auth",
  "verdict": "adopt",
  "free": "MIT self-host $0, no MAU limit, users in your own DB",
  "paid": "Optional infra Pro $20/mo",
  "source": "https://better-auth.com/pricing",
  "note": "Only local-first pick; cost is ops/patching. Ours already: own one-account E2EE sync, ciphertext-only server \u2014 pattern matches, no migration owed.",
  "free_permanent": true,
  "card_free": true,
  "tracker": false,
  "local_first": true,
  "pauses": false
 },
 {
  "cat": "logins",
  "tier": "best",
  "name": "Clerk",
  "verdict": "consider",
  "free": "Hobby $0 no card: 50,000 MRU/app (retained users, not MAU)",
  "paid": "Pro $20/mo annual, then $0.02/MRU",
  "source": "https://clerk.com/pricing",
  "note": "50k claim true but MRU = returns 24h+ after signup. Prebuilt screens real; identity hosted with them, against local-first.",
  "free_permanent": true,
  "card_free": true,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "analytics",
  "tier": "good",
  "name": "Google Analytics",
  "verdict": "skip",
  "free": "$0 to 10M hits/mo",
  "paid": "Analytics 360 contract only",
  "source": "https://support.google.com/analytics/answer/7124332",
  "note": "_ga cookies 2-year expiry, consent pings to Google. Fails tracker-free outright.",
  "free_permanent": true,
  "card_free": true,
  "tracker": true,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "analytics",
  "tier": "better",
  "name": "Umami",
  "verdict": "consider",
  "free": "Cloud Hobby $0: 100k events/mo, 1 website, 6-mo retention; self-host MIT $0",
  "paid": "Pro $20/mo",
  "source": "https://umami.is/pricing",
  "note": "Cloud: cookieless but data leaves device, collection pauses at 100k cap, 1-site cap vs 4 apps. Self-host MIT avoids both; ours is local consent-first analytics already.",
  "free_permanent": true,
  "card_free": null,
  "tracker": true,
  "local_first": false,
  "pauses": true
 },
 {
  "cat": "analytics",
  "tier": "best",
  "name": "PostHog",
  "verdict": "skip",
  "free": "$0 no card: 1M events, 5k recordings, 1 project",
  "paid": "Events from $0.00005, replay from $0.005",
  "source": "https://posthog.com/pricing",
  "note": "Replay/autocapture capture DOM/text by default \u2014 conflicts tracker-free; self-host unsupported/heavy. Local analytics (#193) already covers ours.",
  "free_permanent": true,
  "card_free": true,
  "tracker": true,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "email",
  "tier": "good",
  "name": "Mailchimp",
  "verdict": "skip",
  "free": "$0: 250 contacts, 500 sends/mo, branding forced",
  "paid": "Essentials from $13/mo",
  "source": "https://mailchimp.com/pricing/marketing/compare-plans/",
  "note": "Newsletter toy; sending pauses past contact/send cap; not transactional app email.",
  "free_permanent": true,
  "card_free": null,
  "tracker": false,
  "local_first": false,
  "pauses": true
 },
 {
  "cat": "email",
  "tier": "better",
  "name": "Mailgun",
  "verdict": "consider",
  "free": "$0 no card: 100/day, 1 domain, 1-day logs",
  "paid": "Basic $15/mo",
  "source": "https://www.mailgun.com/pricing/",
  "note": "Daily cap + 1-day logs hurt debugging; needs verified domain.",
  "free_permanent": true,
  "card_free": true,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "email",
  "tier": "best",
  "name": "Resend",
  "verdict": "consider",
  "free": "$0: 3,000/mo, 100/day cap, 3 domains, no card",
  "paid": "Pro $20/mo 50k/mo",
  "source": "https://resend.com/pricing",
  "note": "3k claim true with daily cap. Real recipients need own verified domain \u2014 blocked until user owns one; then best free sender.",
  "free_permanent": true,
  "card_free": true,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "payments",
  "tier": "good",
  "name": "Paddle",
  "verdict": "consider",
  "free": "No monthly fee; pay per sale",
  "paid": "MoR 5% + 50c all-in incl tax",
  "source": "https://www.paddle.com/pricing",
  "note": "Clean MoR if ever selling; under-$10 bespoke. Not for tips \u2014 Ko-fi/PayPal stays.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "payments",
  "tier": "better",
  "name": "Stripe",
  "verdict": "skip",
  "free": "No monthly fee; pay per payment",
  "paid": "2.9% + 30c; Tax +0.5% calc only; Managed Payments MoR +3.5%",
  "source": "https://stripe.com/payments/pricing",
  "note": "Cheapest headline, tax registration/filing/remit stays on you; +1.5% international, +1% conversion. Admin burden vs Ko-fi tips.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 },
 {
  "cat": "payments",
  "tier": "best",
  "name": "Dodo Payments",
  "verdict": "consider",
  "free": "No monthly/setup fee; pay per sale",
  "paid": "MoR 4% + 40c domestic, +1.5% intl; typical global sub 6% + 40c",
  "source": "https://docs.dodopayments.com/features/mor-introduction",
  "note": "Tax handled 190+ jurisdictions claimed. Eligibility is by ID-issuing country and the accepted list is finite \u2014 verify eligibility before building anything. Payout bi-monthly, $100 threshold default.",
  "free_permanent": false,
  "card_free": false,
  "tracker": false,
  "local_first": false,
  "pauses": false
 }
];
export const STACK_OURS = [
 {
  "area": "deployment",
  "ours": "Cloudflare relay Worker (live) + Vercel an-f/anf-spanish (storage meter 100% Dec 23) + GitHub releases",
  "move": "Static sites to Cloudflare Pages (unlimited static, no meter); Vercel personal-only or retire"
 },
 {
  "area": "database",
  "ours": "Cloudflare D1 (relay) + local SQLite/IndexedDB in apps; account-sync server ciphertext-only",
  "move": "Stay D1/local; Neon only if Postgres ever truly needed; no Supabase pause risk"
 },
 {
  "area": "domains",
  "ours": "No domain confirmed owned (anfbooks.com ownership unanswered); workers.dev relay",
  "move": "If user buys one: Cloudflare Registrar at cost, user tap, recurring spend named"
 },
 {
  "area": "storage",
  "ours": "GitHub release assets (one-click in-app downloads); local/USB packs",
  "move": "R2 candidate for release/pack mirror \u2014 zero egress; enable = user tap"
 },
 {
  "area": "logins",
  "ours": "Own one-account E2EE sync (PBKDF2, recovery key, passkey); no hosted identity",
  "move": "Keep; Better Auth pattern validates direction; Clerk/Auth0 would move identity off-device"
 },
 {
  "area": "analytics",
  "ours": "Local-only consent-first analytics, default off, revoke wipes; tracker gate in CI",
  "move": "Keep; no GA/PostHog/Umami cloud; Cloudflare Web Analytics only proxied first-party + opt-in"
 },
 {
  "area": "email",
  "ours": "Apps Gmail + forwarding; no transactional sender",
  "move": "Resend free after a domain is owned+verified; until then no user email promised"
 },
 {
  "area": "payments",
  "ours": "Ko-fi tip jar, PayPal connected, $5 min, nothing locked",
  "move": "Keep for tips; Paddle/Dodo only if selling a product, Dodo eligibility verified first"
 }
];
export const STACK_PLAN = [
 {
  "step": "Move static sites (an-f, anf-spanish) Vercel -> Cloudflare Pages",
  "tap": "user deploy tap",
  "why": "Unlimited static/no bandwidth meter vs 100 GB Hobby cap + non-commercial bar + storage meter full"
 },
 {
  "step": "Keep relay on Workers + D1; add R2 bucket for release/pack mirror",
  "tap": "user enable tap",
  "why": "Zero egress downloads; one account; D1 free 5M reads/100k writes daily already covers relay"
 },
 {
  "step": "Analytics stays local; optional Cloudflare Web Analytics proxied first-party",
  "tap": "user opt-in tap",
  "why": "Cookieless/no fingerprint, but beacon is third-party unless proxied; local default wins"
 },
 {
  "step": "Buy/transfer one domain at Cloudflare Registrar only if user wants email/identity",
  "tap": "user spend tap",
  "why": "At-cost renewal; unlocks Resend verified sending + custom domain; recurring cost named yearly"
 },
 {
  "step": "Resend free tier after domain verified",
  "tap": "user signup tap",
  "why": "3,000/mo, 100/day \u2014 enough for account mail; no card"
 },
 {
  "step": "Payments unchanged: Ko-fi/PayPal tips; MoR only on a future product sale",
  "tap": "user decision",
  "why": "Apps free/nothing locked; Dodo eligibility unverified for ID country; Paddle under-$10 bespoke"
 }
];
export const STACK_ACCOUNTS_AFTER = "Cloudflare (deploy/D1/R2/registrar/analytics-optional) + GitHub (code/releases) + Ko-fi/PayPal (tips); Resend only after domain; Neon only if Postgres needed";
export interface StackRules {noSpend: boolean; trackerFree: boolean;
  localFirst: boolean; noCard: boolean; noPause: boolean}
export const DEFAULT_RULES: StackRules = {noSpend: true,
  trackerFree: true, localFirst: false, noCard: false, noPause: true};
export function stackAgeDays(today?: string): number {
  const t = today ?? new Date().toISOString().slice(0, 10);
  const ms = Date.parse(t) - Date.parse(STACK_CHECKED);
  return Number.isFinite(ms) ? Math.floor(ms / 86400000) : 9999;
}
export const stackStale = (today?: string) => stackAgeDays(today) > 45;
export interface PickRow {name: string; tier: string;
  verdict: StackVerdict; passes: boolean; blockedBy: string[];
  note: string}
export function pickStack(rules: StackRules = DEFAULT_RULES):
    Record<string, PickRow[]> {
  const out: Record<string, PickRow[]> = {};
  const rank = {adopt: 0, consider: 1, skip: 2};
  for (const r of STACK_CATALOG) {
    const blockedBy: string[] = [];
    if (rules.noSpend && !r.free_permanent) blockedBy.push('no permanent free tier');
    if (rules.trackerFree && r.tracker) blockedBy.push('tracker by default');
    if (rules.localFirst && !r.local_first) blockedBy.push('not local-first');
    if (rules.noCard && r.card_free !== true) blockedBy.push('card required or unverified');
    if (rules.noPause && r.pauses) blockedBy.push('pauses/sleeps on free tier');
    if (r.verdict === 'skip') blockedBy.push('house verdict: skip');
    (out[r.cat] ??= []).push({name: r.name, tier: r.tier,
      verdict: r.verdict, passes: blockedBy.length === 0,
      blockedBy, note: r.note});
  }
  for (const cat of Object.keys(out)) {
    out[cat].sort((a, b) => Number(!a.passes) - Number(!b.passes) ||
      rank[a.verdict] - rank[b.verdict]);
  }
  return out;
}
export interface StackCostInput {storedGb: number; egressGbMonth: number;
  readOpsMillions?: number; writeOpsMillions?: number; mau: number;
  emailsMonth: number; emailsDayPeak: number; eventsMonth: number;
  salePrice: number; salesMonth: number; international?: boolean}
const r2 = (v: number) => Math.round(v * 100) / 100;
function num(v: number, key: string, hi: number): number {
  if (!Number.isFinite(v) || v < 0 || v > hi) {
    throw new Error(`${key} must be between 0 and ${hi}`);
  }
  return v;
}
export function stackCost(i: StackCostInput, today?: string) {
  const stored = num(i.storedGb, 'storedGb', 1e6);
  const egress = num(i.egressGbMonth, 'egressGbMonth', 1e7);
  const reads = num(i.readOpsMillions ?? 10, 'readOpsMillions', 1e6);
  const writes = num(i.writeOpsMillions ?? 1, 'writeOpsMillions', 1e6);
  const mau = Math.floor(num(i.mau, 'mau', 1e9));
  const emails = num(i.emailsMonth, 'emailsMonth', 1e9);
  const emailsDay = num(i.emailsDayPeak, 'emailsDayPeak', 1e9);
  const events = num(i.eventsMonth, 'eventsMonth', 1e12);
  const price = num(i.salePrice, 'salePrice', 1e6);
  const sales = Math.floor(num(i.salesMonth, 'salesMonth', 1e9));
  const fee = (pct: number, fixed: number) => r2(sales * r2(price * pct + fixed));
  const intl = i.international ? 0.015 : 0;
  return {
    checkedAt: STACK_CHECKED, stale: stackStale(today),
    storageMonthlyUsd: {
      s3: r2(stored * 0.023 + Math.max(0, egress - 100) * 0.09),
      b2: r2(Math.max(0, stored - 10) * 6.95 / 1000 +
        Math.max(0, egress - 3 * stored) * 0.01),
      r2: r2(Math.max(0, stored - 10) * ((today ?? new Date().toISOString().slice(0, 10)) >= '2027-01-01' ? 0.0185 : 0.015) +
        Math.max(0, writes - 1) * 4.50 + Math.max(0, reads - 10) * 0.36),
      note: 'R2 egress $0; B2 free to 3x stored; S3 $0.09/GB after 100 GB free aggregated. R2 storage rate rises Jan 1 2027.',
    },
    logins: {auth0FreeFits: mau <= 25000, clerkFreeFits: mau <= 50000,
      clerkOverageUsd: mau > 50000 ? r2(20 + (mau - 50000) * 0.02) : 0,
      supabaseFreeFits: mau <= 50000, betterAuthSelfhostUsd: 0,
      note: 'Clerk counts MRU (retained), not MAU — MAU input is an upper bound.'},
    email: {resendFreeFits: emails <= 3000 && emailsDay <= 100 && emailsDay <= emails,
      mailgunFreeFits: emailsDay <= 100 && emails <= 3000 && emailsDay <= emails,
      mailchimpFreeFits: emails <= 500,
      note: 'Real sending needs own verified domain; Resend 100/day cap inside 3,000/mo.'},
    analytics: {umamiCloudFreeFits: events <= 100000,
      posthogFreeFits: events <= 1000000, gaFreeFits: events <= 10000000,
      houseVerdict: 'local analytics default; cloud analytics tracker-flagged regardless of fit'},
    paymentsMonthlyFeesUsd: {paddle: fee(0.05, 0.50),
      stripe: fee(0.029 + intl, 0.30),
      stripeManagedMor: fee(0.064 + intl, 0.30),
      dodo: fee(0.04 + intl, 0.40), gross: r2(price * sales),
      note: 'Tips stay Ko-fi/PayPal; MoR only if selling. Dodo eligibility by ID country unverified.'},
    domains: {godaddyRenewalYr: 23.19, namecheapRenewalYr: 20.18,
      threeYearRenewals: {godaddy: r2(23.19 * 3), namecheap: r2(20.18 * 3)},
      cloudflareRegistrar: 'registry + ICANN at cost, no markup (exact total at checkout, user tap)'},
  };
}
export function stackReceipt(rules: StackRules, input: StackCostInput): string {
  const picks = pickStack(rules);
  const lines = [`Stack Desk receipt — figures checked ${STACK_CHECKED}` +
    (stackAgeDays() > 45 ? ' (STALE, re-check sources)' : '')];
  for (const [cat, rows] of Object.entries(picks)) {
    const top = rows.find((r) => r.passes);
    lines.push(`${cat}: ${top ? `${top.name} (${top.verdict})` : 'none passes rules'}`);
  }
  lines.push(JSON.stringify(stackCost(input), null, 2));
  lines.push('Manual: signups, domains, payments, deploys are user taps; no accounts created.');
  return lines.join('\n');
}
