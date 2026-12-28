/**
 * Offer & connector truth check — original code.
 *
 * Pattern adopted from studying short-form "free top plan + connect
 * 1,000 apps with one prompt" tutorials (Dec 27, 2026): the useful
 * core is (1) a gated free-programme application and (2) one MCP
 * connector fanning out to many apps. The hype is dropping the gate.
 * This module puts the gate back, in the open:
 *
 * - Eligibility is computed from numbers the user types, against the
 *   published thresholds of the Claude for Open Source programme
 *   (Anthropic terms, read Dec 27, 2026). Meeting a threshold means
 *   "may be considered", never "approved": selection is discretionary
 *   and capped. Nothing is submitted from here.
 * - A connector plan validates an MCP address the user pastes,
 *   refuses credential-bearing or non-HTTPS addresses, and turns a
 *   one-prompt multi-app chain into ordered PROPOSED steps, each
 *   labelled read / write / send / spend with the approval it would
 *   need. Planning approves nothing: send and spend steps are never
 *   marked runnable from a plan alone. Credential-shaped text and
 *   private recipients in the chain are redacted before preview and
 *   before the receipt is saved — recognized credential-shaped text is not echoed or stored.
 *   No account is connected, no token is stored, nothing is called.
 */

export interface OssProfile {
  /** Aggregate dependent repositories of maintained projects. */
  dependentRepos: number;
  /** Aggregate dependent packages. */
  dependentPackages: number;
  /** Aggregate monthly downloads across public registries. */
  monthlyDownloads: number;
  /** Listed committer/maintainer of a recognised foundation/language project. */
  foundationCommitter: boolean;
  /** PRs merged into public repos the user does not own, last 12 months. */
  mergedExternalPrs: number;
  /** Unique external contributors with merged PRs on one maintained repo, 12m. */
  externalContributors: number;
  /** Best OpenSSF criticality score of a maintained repo (0 when unknown). */
  openssfScore: number;
  /** Age of the GitHub account in years. */
  githubAccountYears: number;
  /** Public OSS activity within the last 90 days. */
  activeLast90Days: boolean;
  /** Maintains/contributes to an OSI-licensed project. */
  osiLicensedProject: boolean;
  /** Maintains something the ecosystem depends on, below the numeric bars. */
  ecosystemImpact: boolean;
}

export type OssVerdict = 'may-apply' | 'discretionary-only' | 'not-yet';

export interface OssAssessment {
  verdict: OssVerdict;
  /** Maintainer-track bars met, in plain words. */
  barsMet: string[];
  /** General gates failed, in plain words. */
  gatesFailed: string[];
  /** Closest unmet bar and the distance to it, when none is met. */
  nearestGap: string | null;
  /** Honest next steps, ordered. */
  nextSteps: string[];
}

const num = (v: number): number =>
  Number.isFinite(v) && v > 0 ? v : 0;

export function assessOssOffer(p: OssProfile): OssAssessment {
  const barsMet: string[] = [];
  if (num(p.dependentRepos) >= 500) barsMet.push('500+ dependent repositories');
  if (num(p.dependentPackages) >= 100) barsMet.push('100+ dependent packages');
  if (num(p.monthlyDownloads) >= 200_000) barsMet.push('200,000+ monthly downloads');
  if (p.foundationCommitter) barsMet.push('listed foundation/language committer');
  if (num(p.mergedExternalPrs) >= 100) barsMet.push('100+ merged PRs into repos you do not own (12 months)');
  if (num(p.externalContributors) >= 20) barsMet.push('20+ unique external contributors merged (12 months)');
  if (num(p.openssfScore) >= 0.4) barsMet.push('OpenSSF criticality score 0.4+');

  const gatesFailed: string[] = [];
  if (num(p.githubAccountYears) < 2) gatesFailed.push('GitHub account must be at least 2 years old');
  if (!p.activeLast90Days) gatesFailed.push('needs public OSS activity in the last 90 days');
  if (!p.osiLicensedProject) gatesFailed.push('needs a project under an OSI-approved licence (MIT, Apache 2.0, …)');

  let nearestGap: string | null = null;
  if (!barsMet.length) {
    const gaps: Array<[number, string]> = [
      [num(p.dependentRepos) / 500, `${500 - num(p.dependentRepos)} more dependent repositories (bar: 500)`],
      [num(p.dependentPackages) / 100, `${100 - num(p.dependentPackages)} more dependent packages (bar: 100)`],
      [num(p.monthlyDownloads) / 200_000, `${(200_000 - num(p.monthlyDownloads)).toLocaleString('en-US')} more monthly downloads (bar: 200,000)`],
      [num(p.mergedExternalPrs) / 100, `${100 - num(p.mergedExternalPrs)} more merged PRs into repos you do not own (bar: 100 in 12 months)`],
      [num(p.externalContributors) / 20, `${20 - num(p.externalContributors)} more unique external contributors merged (bar: 20 in 12 months)`],
      [num(p.openssfScore) / 0.4, `OpenSSF criticality ${(0.4 - num(p.openssfScore)).toFixed(2)} higher (bar: 0.40)`],
    ];
    gaps.sort((a, b) => b[0] - a[0]);
    nearestGap = gaps[0][1];
  }

  const verdict: OssVerdict =
    barsMet.length && !gatesFailed.length
      ? 'may-apply'
      : p.ecosystemImpact && !gatesFailed.length
        ? 'discretionary-only'
        : 'not-yet';

  const nextSteps: string[] = [];
  if (gatesFailed.length) nextSteps.push('Clear the general gates first: ' + gatesFailed.join('; ') + '.');
  if (verdict === 'may-apply') {
    nextSteps.push('You may apply — approval is still Anthropic\'s discretion, capped at 10,000 recipients, and only approved applicants are contacted.');
    nextSteps.push('Prepare evidence links for: ' + barsMet.join(', ') + '.');
    nextSteps.push('If approved, activate within 90 days; the 6 months run consecutively and overages can still be charged.');
  } else if (verdict === 'discretionary-only') {
    nextSteps.push('No numeric bar met: the only route is the discretionary Ecosystem Impact track — explain, in under 500 words, what depends on your project and your role in it.');
    if (nearestGap) nextSteps.push('Nearest numeric bar: ' + nearestGap + '.');
  } else {
    if (nearestGap) nextSteps.push('Nearest numeric bar: ' + nearestGap + '.');
    nextSteps.push('Do not inflate metrics: the terms disqualify automated, purchased or padded activity.');
    nextSteps.push('Re-check after real growth; applying early with no bar met only spends the one application.');
  }
  return { verdict, barsMet, gatesFailed, nearestGap, nextSteps };
}

/** Honest decomposition of the tutorial claims, shown before any input. */
export const OFFER_CLAIMS: ReadonlyArray<{ claim: string; truth: string }> = [
  { claim: '"Free for six months, 30 seconds to set up"', truth: 'Real programme, gated: 6 months of the $200/mo Ultra plan for approved open-source maintainers/contributors only. The form is quick; approval is discretionary, capped at 10,000, and silence means no decision yet.' },
  { claim: '"Almost unlimited usage, Fable included"', truth: 'Ultra is 10x Pro weekly usage (no 5-hour limit for verified accounts); Fable counts up to half the weekly limit. Large, not unlimited. Overages can be charged even during the free months.' },
  { claim: '"Connect 1,000+ apps with one MCP link"', truth: 'Aggregator catalogues claim 1,000–2,000+ toolkits depending on the page. Each app still needs its own OAuth sign-in and scopes; free tiers cap tool calls per month.' },
  { claim: '"One prompt does anything: post, email, boost with ads"', truth: 'A prompt can chain only connected, authorised tools. Posting, sending and ad spend are separate consequential actions — plan them as steps with an approval each, never as one blind run.' },
];

export type StepKind = 'read' | 'write' | 'send' | 'spend';

export interface ChainStep {
  /** Proposed step text or a fixed refusal, safe to preview and save. */
  text: string;
  kind: StepKind;
  /** Approval the user must give before this step could ever run.
   *  A planned step is proposed, never approved by being planned. */
  approval: string;
  /** True when the whole chain was withheld for credential-shaped text. */
  credentialRedacted: boolean;
}

/** Credential-safe capture boundary for chain text. Same secret
 *  shapes the work-log/eval gates drop (known token prefixes, bearer
 *  tokens, JWTs, private keys, key=value pairs, credential-bearing
 *  URLs), plus token-like URL query/fragment values and email
 *  recipients. Applied in planChain (before preview) and again in
 *  offerReceipt (before Save), so recognized credential-shaped text is not echoed or stored
 *  even if a caller hands the receipt unplanned steps. */
const CREDENTIAL_SHAPES: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/gi,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
  /\bBearer(?:\s+|[:=]\s*)\S+/gi,
  /\bey[A-Za-z0-9_-]+\.ey[A-Za-z0-9_-]+\.[A-Za-z0-9_.-]+\b/g,
  /\b(?:password|passwd|pwd|passphrase|cookie|session|credential|auth|(?:api|private|access|secret)[\s_-]?key|(?:(?:access|auth|refresh|api|id|session|bearer|client)[\s_-]?)?token|(?:(?:client|app)[\s_-]?)?secret|authorization)["']?\s*[:=]/gi,
  /\b(?:password|passwd|pwd|passphrase)\s+is\s+\S+/gi,
  /\bauthorization\s+(?:basic|bearer)\s+\S+/gi,
  /https?:\/\/[^\s/@]+:[^\s/@]+@[^\s]*/gi,
  /https?:\/\/[^\s]*[?#][^\s]*(?:token|key|secret|auth|password|pwd|passphrase|cookie|session|credential|sig|signature)[^\s]*/gi,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
];

export function credentialSafeText(text: string): { text: string; redacted: boolean } {
  // Detect percent-encoded ASCII delimiters, labels and recipients too.
  // Never retain fragments of a detected secret: quotes, spaces and
  // separators do not reliably tell us where arbitrary credentials end.
  const decodeOnce = (value: string): string => value.replace(/%[0-9a-f]{2}/gi,
    (part) => String.fromCharCode(Number.parseInt(part.slice(1), 16)));
  const decoded = decodeOnce(decodeOnce(text));
  const redacted = CREDENTIAL_SHAPES.some((shape) =>
    text.search(shape) >= 0 || decoded.search(shape) >= 0);
  return { text: redacted ? '[redacted]' : text, redacted };
}

const KIND_CUES: Array<[StepKind, RegExp, string]> = [
  ['spend', /\b(boost|ads?|advertis\w*|pay|buy|purchase|charge|budget|spend)\b/i, 'Approve the exact amount and audience first — spend is never pre-approved by a plan'],
  ['send', /\b(email|send|message|dm|post|publish|tweet|reply)\b/i, 'Approve the exact text and recipient/audience first'],
  ['write', /\b(create|update|edit|log|book|schedule|add|upload|save)\b/i, 'Approve the change; keep an undo or a receipt'],
  ['read', /\b(read|check|list|search|find|summari[sz]e|report)\b/i, 'Read-only; still confirm which account it reads'],
];

const CHAIN_REFUSED = '[redacted] No chain steps were planned. Remove sensitive text and check again.';

function classifyStep(text: string): ChainStep {
  const hit = KIND_CUES.find(([, re]) => re.test(text));
  return {
    text, kind: hit ? hit[0] : 'write',
    approval: hit ? hit[2] : 'Unknown action — approve the exact change before it runs',
    credentialRedacted: false,
  };
}

/** Split a clean one-prompt chain into ordered PROPOSED steps.
 *  Refuse the entire original prompt before splitting if any recognized
 *  credential or private recipient appears: a secret can itself contain
 *  the delimiters, so redacting individual steps cannot be safe.
 *  Unknown verbs are treated as writes — the safer default. */
export function planChain(prompt: string): ChainStep[] {
  if (credentialSafeText(prompt).redacted) {
    return [{
      text: CHAIN_REFUSED, kind: 'write',
      approval: 'No action planned', credentialRedacted: true,
    }];
  }
  const parts = prompt
    .split(/\s*(?:,|;|\band then\b|\bthen\b|\band\b)\s*/i)
    .map((s) => s.trim().replace(/\.$/, ''))
    .filter(Boolean);
  const shown = parts.slice(0, 12);
  if (parts.length > shown.length) {
    shown.push(`(+${parts.length - shown.length} more steps not shown — split the prompt and plan the rest separately)`);
  }
  return shown.map(classifyStep);
}

export interface ConnectorCheck {
  ok: boolean;
  problems: string[];
  host: string | null;
}

const CONNECTOR_PROBLEMS = {
  invalid: 'That is not a valid web address.',
  protocol: 'Connector address must start with https:// — plain http would expose every connected account.',
  userinfo: 'Address embeds a username/password. Remove it; sign-in belongs in the OAuth flow, never in a pasted link.',
  query: "Address carries a secret-looking query parameter. Treat it as exposed: rotate it and use the provider's OAuth sign-in instead.",
  fragment: 'Address carries a secret-looking fragment after #. Treat it as exposed: rotate it and use OAuth sign-in instead.',
  host: 'Host looks incomplete — check you copied the whole MCP link.',
  sensitive: 'Address contains credential-shaped or private recipient text. Remove it; if a real secret was pasted, rotate it.',
  receipt: 'Connector check could not be verified locally.',
};

/** Validate a pasted MCP connector address without calling it.
 *  Refuses non-HTTPS, embedded credentials, and token-looking query
 *  strings — a connector address should carry no secret. */
export function checkConnectorUrl(raw: string): ConnectorCheck {
  const problems: string[] = [];
  const shaped = credentialSafeText(raw).redacted;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, problems: [shaped ? CONNECTOR_PROBLEMS.sensitive : CONNECTOR_PROBLEMS.invalid], host: null };
  }
  const userinfo = !!(url.username || url.password);
  const query = [...url.searchParams.keys()].some((key) => /token|key|secret|auth|password|pwd|passphrase|cookie|session|credential|sig|signature/i.test(key));
  const fragment = /token|key|secret|auth|password|pwd|passphrase|cookie|session|credential|sig|signature/i.test(url.hash);
  if (url.protocol !== 'https:') problems.push(CONNECTOR_PROBLEMS.protocol);
  if (userinfo) problems.push(CONNECTOR_PROBLEMS.userinfo);
  if (query) problems.push(CONNECTOR_PROBLEMS.query);
  if (fragment) problems.push(CONNECTOR_PROBLEMS.fragment);
  if (!url.hostname.includes('.')) problems.push(CONNECTOR_PROBLEMS.host);
  if (shaped && !(userinfo || query || fragment)) problems.push(CONNECTOR_PROBLEMS.sensitive);
  return { ok: problems.length === 0, problems, host: shaped || userinfo || query || fragment ? null : url.hostname || null };
}

function safeConnectorHost(host: string | null): boolean {
  if (typeof host !== 'string' || credentialSafeText(host).redacted) return false;
  try {
    const url = new URL(`https://${host}`);
    // Only the canonical, bare hostname produced by checkConnectorUrl,
    // never userinfo, a path, query, fragment, port or arbitrary receipt text.
    return host.includes('.') && url.hostname === host && url.href === `https://${host}/`;
  } catch {
    return false;
  }
}

/** Receipt saved to today's log. States plainly what did not happen. */
export function offerReceipt(
  a: OssAssessment,
  connector: ConnectorCheck | null,
  steps: ChainStep[],
  dateIso: string,
): string {
  const lines = [
    `## Offer & connector truth check — ${dateIso}`,
    '',
    a.verdict === 'may-apply'
      ? 'Verdict: you may apply for the 6-month free Ultra programme (approval is discretionary, capped at 10,000).'
      : a.verdict === 'discretionary-only'
        ? 'Verdict: no numeric bar met — discretionary Ecosystem Impact track only.'
        : 'Verdict: not yet eligible on the numbers entered.',
  ];
  if (a.barsMet.length) lines.push('Bars met: ' + a.barsMet.join(', ') + '.');
  if (a.gatesFailed.length) lines.push('General gates failed: ' + a.gatesFailed.join('; ') + '.');
  if (a.nearestGap) lines.push('Nearest bar: ' + a.nearestGap + '.');
  lines.push('', 'Next steps:', ...a.nextSteps.map((s) => '- ' + s));
  if (connector) {
    if (connector.ok === true && safeConnectorHost(connector.host) &&
        Array.isArray(connector.problems) && connector.problems.length === 0) {
      lines.push('', `Connector address checked locally: https host ${connector.host}, no embedded credential. Not connected, not called.`);
    } else {
      // Only display our own fixed refusal messages, never arbitrary
      // caller-supplied problem text (including parameter names).
      const allowed = new Set(Object.values(CONNECTOR_PROBLEMS));
      const safe = Array.isArray(connector.problems)
        ? connector.problems.filter((problem) => allowed.has(problem)) : [];
      lines.push('', 'Connector address refused: ' + (safe.length ? safe.join(' ') : CONNECTOR_PROBLEMS.receipt));
    }
  }
  if (steps.length) {
    // A caller may have bypassed planChain or supplied pre-split steps.
    // Refuse the entire set if a recognized shape appears, and derive
    // labels locally instead of echoing any supplied kind or approval.
    const refused = steps.some((s) => !s || typeof s.text !== 'string' ||
      s.credentialRedacted || credentialSafeText(s.text).redacted ||
      (typeof s.kind === 'string' && credentialSafeText(s.kind).redacted) ||
      (typeof s.approval === 'string' && credentialSafeText(s.approval).redacted)) ||
      credentialSafeText(steps.map((s) => s?.text ?? '').join('\n')).redacted;
    if (refused) {
      lines.push('', 'One-prompt chain — proposed steps (nothing approved, nothing ran):', CHAIN_REFUSED,
        'Credential-shaped text was removed by withholding the whole chain; it was not previewed or stored. If a real secret was pasted, rotate it.');
    } else {
      lines.push('', 'One-prompt chain, split into proposed steps (nothing approved, nothing ran):');
      steps.map((s) => classifyStep(s.text)).forEach((s, i) => lines.push(
        `${i + 1}. [${s.kind}] ${s.text} — ${s.approval}.`));
    }
  }
  lines.push('', 'Nothing was submitted, connected, sent or spent from AnF. Numbers were typed by hand and not verified against GitHub or any registry.');
  return lines.join('\n');
}
