// Defensive, local-only message safety for the user.
//
// What this is: a deterministic checker for a message the user already
// received and chose to paste in, plus a hygiene checklist for the user's
// own accounts and small helpers so exports/share copies leak less.
// What this is NOT, by design: no looking up other people, no face
// recognition, no spoofing or phishing-simulation sending, no leaked-data
// lookup, no network call of any kind, and no auto-delete / auto-block.
// A display name is never treated as proof of who sent anything, and
// "no signals found" is never worded as "safe".

export interface MessageLink { text?: string; href: string }
export interface MessageInput {
  from?: string;
  replyTo?: string;
  subject?: string;
  body?: string;
  /** Raw headers exactly as the user pasted them, if they did. */
  headers?: string;
  links?: MessageLink[];
  /** Attachment file names only. Contents are never opened here. */
  attachments?: string[];
}
export interface SafetyOptions {
  /** Domains the user says they really deal with, e.g. "example.com". */
  knownDomains?: string[];
}
export type Severity = 'high' | 'medium' | 'low' | 'info';
export interface Signal { id: string; severity: Severity; detail: string }
export type AuthResult = 'pass' | 'fail' | 'softfail' | 'neutral' | 'none' | 'unknown';
export interface MessageVerdict {
  verdict: 'likely-phishing' | 'suspicious' | 'no-signals-found' | 'unknown';
  /** Plain words for the user. Never claims a message is safe. */
  summary: string;
  signals: Signal[];
  authentication: {
    spf: AuthResult; dkim: AuthResult; dmarc: AuthResult;
    source: 'headers-as-provided' | 'not-provided';
    /** How many Authentication-Results headers were provided. This app
     *  cannot tell which server wrote any of them, so more than one is
     *  never silently collapsed to the first (or the rosiest). */
    headerCount: number;
    /** True when the provided headers disagree about a result. The
     *  worst result is the one reported above. */
    conflicting: boolean;
  };
  /** What was missing, so a thin check cannot look thorough. */
  notChecked: string[];
}

const MAX_TEXT = 50_000;
const cap = (s: unknown): string => (typeof s === 'string' ? s.slice(0, MAX_TEXT) : '');

// ---- addresses and domains -------------------------------------------------

export function parseMailbox(raw: string): { display: string; address: string; domain: string } | null {
  const s = cap(raw).trim();
  const angled = s.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  const bare = s.match(/^([^\s<>]+@[^\s<>]+)$/);
  const address = (angled?.[2] ?? bare?.[1] ?? '').toLowerCase().replace(/[.,;]+$/, '');
  if (!address.includes('@')) return null;
  const domain = address.slice(address.lastIndexOf('@') + 1).replace(/\.$/, '');
  if (!domain.includes('.') && domain !== 'localhost') return null;
  const display = (angled?.[1] ?? '').trim().replace(/^"|"$/g, '').trim();
  return { display, address, domain };
}

const TWO_PART_SUFFIXES = new Set(['co.uk','org.uk','ac.uk','gov.uk','co.ke','ac.ke','go.ke','or.ke','co.za','com.au','net.au','co.nz','com.br','co.in','com.ng','org.ng','co.tz','co.ug']);
/** Registrable-domain approximation (small built-in suffix list, not the full PSL). */
export function registrableDomain(host: string): string {
  const h = host.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  const parts = h.split('.').filter(Boolean);
  if (parts.length <= 2) return h;
  return TWO_PART_SUFFIXES.has(parts.slice(-2).join('.')) ? parts.slice(-3).join('.') : parts.slice(-2).join('.');
}

// A domain as it appears in visible text (link text, a display name).
// Two-part endings are tried BEFORE one-part ones and the match may not
// stop in front of another label: example.co.uk is example.co.uk, never
// "example.co" (which once made a link to itself look like a mismatch),
// and example.com.evil.test does not read as example.com.
const DOMAIN_IN_TEXT = String.raw`(?:[\w-]+\.)+(?:${[...TWO_PART_SUFFIXES].map((s) => s.replace('.', String.raw`\.`)).join('|')}|com|net|org|edu|gov|io|co|ke|info|biz)\b(?!\.[\w-])`;

// Letters that look Latin but are not (Cyrillic/Greek lookalikes, plus a few
// digit/letter swaps attackers use). Skeleton only — never "corrects" input.
const CONFUSABLES: Record<string, string> = {
  'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x','к':'k','м':'m','н':'h','т':'t','в':'b','ѕ':'s','і':'i','ј':'j','ԁ':'d','ɡ':'g','ո':'n',
  'α':'a','ε':'e','ο':'o','ρ':'p','τ':'t','υ':'u','χ':'x','κ':'k','ν':'v','ι':'i',
  '0':'o','1':'l','5':'s','8':'b','rn':'m','vv':'w','cl':'d',
};
export function domainSkeleton(domain: string): string {
  let s = domain.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/rn|vv|cl/g, (m) => CONFUSABLES[m] ?? m);
  return [...s].map((ch) => CONFUSABLES[ch] ?? ch).join('').replace(/-/g, '');
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

// Words a lure domain glues to a borrowed name. A name merely *inside*
// another word is not borrowing: purchase/jpmorganchase are not chase,
// pineapple is not apple.
const LURE_WORDS = new Set(['secure','security','login','signin','verify','verification','support','account','accounts','update','alert','alerts','service','services','online','auth','billing','help','official','portal','my','app','web','mail','recovery','unlock','confirm','center','centre']);

/** Why a domain looks like an imitation of a known one, or null.
 *  Severity is honest about strength: dressing up letters or hiding the
 *  real domain is high; a borrowed name at a label boundary is medium
 *  (high with a lure word); bare letter-distance alone is only ever
 *  medium/low, because apply is one letter from apple and is nobody's
 *  imitation. */
export function lookalikeOf(domain: string, knownDomains: string[]): { known: string; why: string; severity: Severity } | null {
  const d = domain.toLowerCase().replace(/\.$/, '');
  const reg = registrableDomain(d);
  // A domain the user really listed is never an imitation of another listed one.
  if (knownDomains.some((k) => registrableDomain(cap(k).trim().toLowerCase()) === reg)) return null;
  for (const raw of knownDomains) {
    const known = registrableDomain(cap(raw).trim().toLowerCase());
    if (!known || !known.includes('.')) continue;
    if (reg === known) continue; // the real thing, or a subdomain of it
    if (d === known || d.endsWith('.' + known)) continue;
    if (d.startsWith(known + '.') || d.includes('.' + known + '.'))
      return { known, severity: 'high', why: `"${known}" is only a subdomain label here — the site actually belongs to "${reg}"` };
    if (domainSkeleton(reg) === domainSkeleton(known))
      return { known, severity: 'high', why: `"${reg}" is dressed up to read as "${known}" (lookalike letters or letter swaps)` };
    const label = known.split('.')[0];
    const regLabel = reg.split('.')[0];
    const suffix = reg.slice(regLabel.length);
    if (label.length >= 4) {
      if (regLabel === label)
        return { known, severity: 'medium', why: `"${reg}" uses the exact name "${label}" under a different ending — it is not "${known}"` };
      // Label boundary only: a whole hyphen segment, or the name glued
      // to a lure word. Never a substring of an ordinary longer word.
      const segments = regLabel.split('-');
      if (segments.length > 1 && segments.includes(label)) {
        const lure = segments.some((x) => x !== label && LURE_WORDS.has(x));
        return { known, severity: lure ? 'high' : 'low',
          why: lure ? `"${reg}" borrows the name "${label}" with a sign-in-style word attached, but is not "${known}"`
                    : `"${reg}" contains the name "${label}" as one part of a hyphenated name. That can be innocent; it is still not "${known}"` };
      }
      const glued = regLabel.startsWith(label) ? regLabel.slice(label.length)
        : regLabel.endsWith(label) ? regLabel.slice(0, -label.length) : '';
      if (glued && LURE_WORDS.has(glued))
        return { known, severity: 'high', why: `"${reg}" glues the name "${label}" to "${glued}", but is not "${known}"` };
    }
    // Bare letter-distance, labels only, and only for names long enough
    // that neighbours are not mostly ordinary words. Same first and last
    // letter (goggle/google, a transposed exmaple/example) is a medium
    // hint; anything weaker is low and worded as possibly coincidence.
    if (label.length >= 5 && suffix === known.slice(label.length)) {
      const dist = editDistance(regLabel, label);
      const anchored = regLabel[0] === label[0] && regLabel[regLabel.length - 1] === label[label.length - 1];
      if (dist === 1 || (dist === 2 && label.length >= 7 && anchored))
        return { known, severity: anchored ? 'medium' : 'low',
          why: `"${reg}" is ${dist} letter${dist === 1 ? '' : 's'} away from "${known}"${anchored ? '' : ' — that alone can be coincidence, so read the address itself before trusting it'}` };
    }
  }
  return null;
}

// ---- authentication headers (only what was provided) -----------------------

export function parseAuthentication(headers: string): MessageVerdict['authentication'] {
  const h = cap(headers);
  if (!h.trim()) return { spf: 'unknown', dkim: 'unknown', dmarc: 'unknown', source: 'not-provided', headerCount: 0, conflicting: false };
  // Unfold continuation lines, then read only Authentication-Results /
  // Received-SPF. Anything absent stays 'unknown' — never inferred.
  // These headers are a CLAIM in text the user pasted: a sender can forge
  // them, and real mail often carries several from different hops. So
  // every header is read, the worst result per method is reported (a
  // forged pass placed first can never mask a fail behind it), and
  // disagreement is flagged instead of silently picking one.
  const unfolded = h.replace(/\r?\n[ \t]+/g, ' ');
  const lines = unfolded.split(/\r?\n/);
  const authLines = lines.filter((l) => /^authentication-results\s*:/i.test(l));
  const WORST: AuthResult[] = ['fail', 'softfail', 'none', 'neutral', 'pass'];
  let conflicting = false;
  const combine = (values: AuthResult[]): AuthResult => {
    const present = [...new Set(values.filter((v) => v !== 'unknown'))];
    if (present.length > 1) conflicting = true;
    return WORST.find((w) => present.includes(w)) ?? 'unknown';
  };
  // Quoted strings and comments are prose, not results: a header saying
  // spf=fail reason="dkim=pass" (or (dmarc=pass)) must not mint a pass.
  // They are removed before anything is read, honouring \" escapes and
  // nested comments; an unterminated quote/comment drops the rest of the
  // line rather than letting it speak.
  const unquoted = (line: string): string => {
    let out = '', depth = 0, quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted || depth) {
        if (ch === '\\') i++;                                    // escaped char stays inside
        else if (quoted && ch === '"') quoted = false;
        else if (depth && ch === '(') depth++;
        else if (depth && ch === ')') depth--;
        continue;
      }
      if (ch === '"') { quoted = true; out += ' '; }
      else if (ch === '(') { depth = 1; out += ' '; }
      else out += ch;
    }
    return out;
  };
  // Method and result are case-insensitive in the wild (SPF=FAIL, Spf=Pass);
  // the method must stand at a separator, so x-spf= or spf=passing is not a
  // result either.
  const fromLine = (line: string, name: string): AuthResult[] =>
    [...unquoted(line).matchAll(new RegExp(`(?:^|[;:\\s])${name}\\s*=\\s*(pass|fail|softfail|neutral|none|temperror|permerror)(?![\\w-])`, 'gi'))]
      .map((m) => { const v = m[1].toLowerCase(); return (v === 'temperror' || v === 'permerror' ? 'unknown' : v) as AuthResult; });
  const receivedSpf = lines
    .map((l) => unquoted(l).match(/^received-spf\s*:\s*(pass|fail|softfail|neutral|none)(?![\w-])/i)?.[1].toLowerCase() as AuthResult | undefined)
    .filter((v): v is AuthResult => Boolean(v));
  return {
    spf: combine([...authLines.flatMap((l) => fromLine(l, 'spf')), ...receivedSpf]),
    dkim: combine(authLines.flatMap((l) => fromLine(l, 'dkim'))),
    dmarc: combine(authLines.flatMap((l) => fromLine(l, 'dmarc'))),
    source: 'headers-as-provided', headerCount: authLines.length, conflicting,
  };
}

// ---- the checker -----------------------------------------------------------

const SHORTENERS = new Set(['bit.ly','tinyurl.com','t.co','goo.gl','ow.ly','is.gd','buff.ly','rb.gy','cutt.ly','shorturl.at','tiny.cc','rebrand.ly','bl.ink','s.id']);
const RISKY_EXT = new Set(['exe','scr','com','bat','cmd','ps1','vbs','js','jse','wsf','msi','msp','jar','iso','img','dmg','pkg','deb','rpm','hta','lnk','reg','cpl','gadget','ins','isp','lib','mde','nsh','pif','sct','shb','sys','vb','vbe','vxd','wsc','html','htm','svg']);
const MACRO_EXT = new Set(['docm','xlsm','pptm','dotm','xltm','xlam']);
const URGENCY = /\b(urgent|immediately|act now|within \d+ (?:hours?|minutes?)|account (?:will be |is )?(?:closed|suspended|locked|deleted)|final (?:notice|warning)|expires? (?:today|soon)|verify now|last chance|failure to (?:act|respond))\b/i;
const CREDENTIAL_ASK = /\b(password|passcode|verification code|one[- ]time code|otp|pin number|card number|cvv|social security|sign in to (?:verify|confirm|restore)|confirm your (?:identity|account|details)|update your payment)\b/i;
const MONEY_ASK = /\b(gift cards?|wire transfer|bank transfer|bitcoin|crypto(?:currency)? payment|send (?:me )?money|pay (?:the|this) (?:invoice|fee) (?:now|today)|overdue invoice)\b/i;
const SECRECY = /\b(don'?t tell (?:anyone|anybody)|keep this (?:between us|secret|confidential)|do not (?:call|phone|mention))\b/i;

function domainSignals(domain: string, where: string, known: string[], out: Signal[], seen: Set<string>): void {
  // One signal per domain per kind: the same domain as sender AND link
  // (or in ten links) is one fact, and must not inflate the verdict.
  const once = (id: string, signal: Signal) => {
    const key = `${id}:${registrableDomain(domain)}`;
    if (!seen.has(key)) { seen.add(key); out.push(signal); }
  };
  if (domain.split('.').some((p) => p.startsWith('xn--')))
    once('punycode', { id: 'punycode', severity: 'medium', detail: `The ${where} domain "${domain}" is punycode (xn--), a common way to hide lookalike letters. Read it letter by letter before trusting it.` });
  else if (/[^\x00-\x7F]/.test(domain))
    once('non-ascii-domain', { id: 'non-ascii-domain', severity: 'medium', detail: `The ${where} domain "${domain}" contains non-English letters that can imitate English ones.` });
  const like = lookalikeOf(domain, known);
  if (like) once('lookalike-domain', { id: 'lookalike-domain', severity: like.severity, detail: `The ${where} may be an imitation: ${like.why}.` });
}

export function checkMessage(input: MessageInput, options: SafetyOptions = {}): MessageVerdict {
  const signals: Signal[] = [];
  const seenDomains = new Set<string>();
  const notChecked: string[] = [];
  // Limits keep a hostile paste cheap to check, but they are never
  // silent: whatever a limit cut off is named in notChecked and in the
  // summary, so a truncated check cannot read as a clean one. A lure
  // parked past character 50,000, or as the 51st attachment, is exactly
  // what the user must be told was not looked at.
  const truncated: string[] = [];
  const limit = (what: string, total: number, kept: number, unit: string) => {
    if (total > kept) truncated.push(`${what} beyond the first ${kept} (of ${total} ${unit} — the rest was not checked)`);
  };
  for (const [what, value] of [['sender', input.from], ['reply-to', input.replyTo], ['subject', input.subject],
    ['body', input.body], ['headers', input.headers]] as const)
    if (typeof value === 'string') limit(what, value.length, MAX_TEXT, 'characters');
  const knownAll = (options.knownDomains ?? []).map((d) => cap(d).trim().toLowerCase()).filter(Boolean);
  limit('known domains', knownAll.length, 100, 'domains');
  const known = knownAll.slice(0, 100);
  const from = input.from ? parseMailbox(input.from) : null;
  const replyTo = input.replyTo ? parseMailbox(input.replyTo) : null;
  const body = cap(input.body);
  const subject = cap(input.subject);
  limit('links', (input.links ?? []).length, 100, 'links');
  const links: MessageLink[] = [...(input.links ?? []).slice(0, 100)];
  if (!links.length && body) {
    const found = [...body.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)].map((m) => ({ href: m[0] }));
    limit('links in the body', found.length, 100, 'links');
    links.push(...found.slice(0, 100));
  }
  limit('attachments', (input.attachments ?? []).length, 50, 'attachments');
  const attachments = (input.attachments ?? []).slice(0, 50).map((a) => cap(a).trim()).filter(Boolean);
  if (links.some((l) => (l.href?.length ?? 0) > MAX_TEXT || (l.text?.length ?? 0) > MAX_TEXT)
    || (input.attachments ?? []).slice(0, 50).some((a) => (a?.length ?? 0) > MAX_TEXT)
    || (options.knownDomains ?? []).some((d) => (d?.length ?? 0) > MAX_TEXT))
    truncated.push(`the end of an oversized link, attachment name or known domain (over ${MAX_TEXT} characters — not checked)`);
  notChecked.push(...truncated);
  const authentication = parseAuthentication(input.headers ?? '');

  if (input.from && !from) signals.push({ id: 'unparseable-from', severity: 'medium', detail: 'The sender address could not be read as a normal email address. That alone is worth a pause.' });
  if (!input.from) notChecked.push('sender address (not provided)');
  if (authentication.source === 'not-provided') notChecked.push('SPF/DKIM/DMARC (no headers provided — unknown, not a pass)');
  if (!known.length) notChecked.push('lookalikes of your real banks/school/services (no known domains listed yet)');
  if (!links.length) notChecked.push('links (none provided or found in the text)');

  if (from) {
    domainSignals(from.domain, 'sender', known, signals, seenDomains);
    // Display name carrying a different address/domain than the real one.
    const inName = from.display.match(new RegExp(String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+|${DOMAIN_IN_TEXT}`, 'i'))?.[0]?.toLowerCase();
    if (inName) {
      const nameDomain = registrableDomain(inName.includes('@') ? inName.slice(inName.lastIndexOf('@') + 1) : inName);
      if (nameDomain !== registrableDomain(from.domain))
        signals.push({ id: 'display-name-mismatch', severity: 'high', detail: `The name shown ("${from.display}") points at ${nameDomain}, but the message really came from ${from.address}. Anyone can type any display name.` });
    } else if (from.display) {
      const label = known.find((k) => {
        const l = registrableDomain(k).split('.')[0];
        return l.length >= 4 && new RegExp(`\\b${l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(from.display) && registrableDomain(from.domain) !== registrableDomain(k);
      });
      if (label) signals.push({ id: 'display-name-brand', severity: 'high', detail: `The name shown ("${from.display}") uses a name you know, but the real address is ${from.address}, not ${registrableDomain(label)}. A familiar name is not proof.` });
    }
  }
  if (from && replyTo && registrableDomain(replyTo.domain) !== registrableDomain(from.domain)) {
    domainSignals(replyTo.domain, 'reply-to', known, signals, seenDomains);
    signals.push({ id: 'reply-to-mismatch', severity: 'medium', detail: `Replies would go to ${replyTo.address}, not to the sender's domain (${from.domain}). Legitimate mail sometimes does this; phishing relies on it.` });
  }

  for (const name of ['spf', 'dkim', 'dmarc'] as const) {
    const result = authentication[name];
    if (result === 'fail') signals.push({ id: `${name}-fail`, severity: 'high', detail: `The headers as provided say ${name.toUpperCase()} failed: whoever received this could not confirm it really came from the claimed domain.` });
    else if (result === 'softfail' || result === 'none') signals.push({ id: `${name}-weak`, severity: 'low', detail: `${name.toUpperCase()} was "${result}" in the headers as provided — weak or missing proof of origin.` });
  }
  if (authentication.conflicting)
    signals.push({ id: 'auth-headers-conflicting', severity: 'medium', detail: `The provided headers disagree with each other about authentication (${authentication.headerCount} Authentication-Results header${authentication.headerCount === 1 ? '' : 's'}). This app cannot tell which server wrote which, and a sender can add a forged one — so the worst result is the one shown, and no pass here should be trusted.` });
  else if (authentication.headerCount > 1)
    signals.push({ id: 'auth-headers-multiple', severity: 'info', detail: `${authentication.headerCount} Authentication-Results headers were provided and they agree. Mail that passed through several servers can look like this; this app still cannot verify who wrote them.` });
  if (authentication.spf === 'pass' && authentication.dkim === 'pass' && authentication.dmarc === 'pass' && !authentication.conflicting)
    signals.push({ id: 'auth-pass', severity: 'info', detail: 'The headers as provided claim SPF, DKIM and DMARC all passed. That is a claim in pasted text, not proof this app checked: a sender can forge such headers, and even a genuine pass only ties the message to its actual domain — not to the domain you may think it is, and not to an account that was not taken over.' });

  for (const link of links) {
    const href = cap(link.href).trim();
    let url: URL | null = null;
    try { url = new URL(href); } catch { /* handled below */ }
    if (!url) { signals.push({ id: 'unparseable-link', severity: 'low', detail: `A link could not be read as a normal web address: ${href.slice(0, 80)}` }); continue; }
    if (!/^https?:$/.test(url.protocol)) { signals.push({ id: 'odd-link-scheme', severity: 'high', detail: `A link uses ${url.protocol} instead of a web address. Do not open it.` }); continue; }
    const host = url.hostname.toLowerCase();
    const oncePerHost = (signal: Signal) => { const k = `${signal.id}:${host}`; if (!seenDomains.has(k)) { seenDomains.add(k); signals.push(signal); } };
    if (url.username || url.password) oncePerHost({ id: 'link-credentials', severity: 'high', detail: `A link hides its real destination before an "@": it actually goes to ${host}, whatever the first part says.` });
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) oncePerHost({ id: 'ip-link', severity: 'medium', detail: `A link goes to a raw IP address (${host}) instead of a named site.` });
    if (SHORTENERS.has(registrableDomain(host))) oncePerHost({ id: 'shortened-link', severity: 'medium', detail: `A shortened link (${host}) hides where it really goes until you open it.` });
    if (url.protocol === 'http:') oncePerHost({ id: 'http-link', severity: 'low', detail: `A link to ${host} is plain http, not encrypted. Never type a password there.` });
    domainSignals(host, 'link', known, signals, seenDomains);
    const text = cap(link.text).trim().toLowerCase();
    const textDomain = text.match(new RegExp(String.raw`(?:https?:\/\/)?(${DOMAIN_IN_TEXT})`))?.[1];
    if (textDomain && registrableDomain(textDomain) !== registrableDomain(host))
      oncePerHost({ id: 'link-text-mismatch', severity: 'high', detail: `A link says "${link.text}" but actually goes to ${host}.` });
  }

  for (const name of attachments) {
    const parts = name.toLowerCase().split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1] : '';
    if (parts.length > 2 && ['pdf','doc','docx','xls','xlsx','jpg','png','txt'].includes(parts[parts.length - 2]) && (RISKY_EXT.has(ext) || MACRO_EXT.has(ext)))
      signals.push({ id: 'double-extension', severity: 'high', detail: `"${name}" pretends to be a ${parts[parts.length - 2]} but is really a .${ext}. Do not open it.` });
    else if (RISKY_EXT.has(ext))
      signals.push({ id: 'risky-attachment', severity: 'high', detail: `The attachment "${name}" is a .${ext}, a kind of file that can run code or fake a sign-in page. Do not open it on trust.` });
    else if (MACRO_EXT.has(ext) || ext === 'zip' || ext === 'rar' || ext === '7z')
      signals.push({ id: 'caution-attachment', severity: 'medium', detail: `The attachment "${name}" (.${ext}) can carry macros or hidden files. Confirm with the sender another way first.` });
  }

  const text = `${subject}\n${body}`;
  const urgent = URGENCY.test(text), credential = CREDENTIAL_ASK.test(text), money = MONEY_ASK.test(text);
  if (credential) signals.push({ id: 'credential-ask', severity: links.length ? 'high' : 'medium', detail: 'It asks about a password, code, card or sign-in. Real services do not need you to prove yourself through a message link — go to their app or type their address yourself.' });
  if (money) signals.push({ id: 'money-ask', severity: 'medium', detail: 'It asks for money, a transfer, gift cards or an urgent payment. Confirm through a number you already had, not one in this message.' });
  if (SECRECY.test(text)) signals.push({ id: 'secrecy', severity: 'medium', detail: 'It asks you to keep this quiet or not to call. Secrecy protects the sender, not you.' });
  if (urgent && (links.length || attachments.length || credential || money))
    signals.push({ id: 'urgency-pressure', severity: 'medium', detail: 'It pressures you to act fast and gives you something to click, open or pay. Hurry is the trick: a real deadline survives ten minutes of checking.' });
  else if (urgent) signals.push({ id: 'urgency', severity: 'low', detail: 'The wording is urgent. On its own that proves nothing; it is a reason to slow down, not speed up.' });

  // A low lookalike is a coincidence-grade resemblance (apply/apple,
  // phase/chase, apple-picking). It stays visible as a note and it
  // counts once something real corroborates it, but it never makes a
  // message "suspicious" on its own — however many such neighbours a
  // benign message happens to contain.
  const coincidence = (s: Signal) => s.id === 'lookalike-domain' && s.severity === 'low';
  const corroborated = signals.some((s) => s.severity !== 'info' && !coincidence(s));
  const score = signals.reduce((n, s) => n + (coincidence(s) && !corroborated ? 0
    : s.severity === 'high' ? 3 : s.severity === 'medium' ? 2 : s.severity === 'low' ? 1 : 0), 0);
  const anything = Boolean(from || links.length || attachments.length || authentication.source !== 'not-provided' || body.trim() || subject.trim());
  const verdict: MessageVerdict['verdict'] = !anything ? 'unknown'
    : signals.some((s) => s.severity === 'high') && score >= 5 ? 'likely-phishing'
    : score >= 1 ? 'suspicious'
    : 'no-signals-found';
  const base = verdict === 'unknown' ? 'Not enough was provided to check anything. Unknown is not safe.'
    : verdict === 'likely-phishing' ? 'Likely phishing. Do not click, open, reply or pay. If it might be real, reach the sender through a contact you already had.'
    : verdict === 'suspicious' ? 'Suspicious. Slow down and confirm through a contact you already had before clicking, opening or paying anything.'
    : signals.some(coincidence)
      ? 'Nothing here is a warning sign on its own — an address merely resembles one you know, which alone can be coincidence (see the note). That is not a promise it is safe — a taken-over real account passes every check here.'
      : 'No warning signs were found in what was provided. That is not a promise it is safe — a taken-over real account passes every check here.';
  const summary = truncated.length
    ? `${base} Part of the input was beyond this checker's limits and was not checked — see what was not checked.`
    : base;
  return { verdict, summary, signals, authentication, notChecked };
}

// ---- the user's own footprint (static, local, nothing sent) ---------------

export interface ChecklistItem { id: string; title: string; why: string; how: string; officialUrl?: string }
export const FOOTPRINT_CHECKLIST: ChecklistItem[] = [
  { id: 'unique-passwords', title: 'A different password for every account', why: 'One leaked site should not unlock your email, bank and school accounts too.', how: 'Use a password manager and let it invent long passwords. Change reused ones first, email before everything.' },
  { id: 'passkeys-2fa', title: 'Passkeys or two-step sign-in everywhere it is offered', why: 'A stolen password alone then is not enough, and passkeys refuse lookalike sites.', how: 'Prefer passkeys, then an authenticator app, then text codes. Save recovery codes offline, not in a photo.' },
  { id: 'breach-check', title: 'Check your own email on Have I Been Pwned', why: 'It tells you which of your accounts appeared in known breaches so you can change those passwords.', how: 'Open the official site yourself and type your address there. This app never looks you up and sends nothing.', officialUrl: 'https://haveibeenpwned.com' },
  { id: 'email-first', title: 'Lock down the email that resets everything', why: 'Whoever holds your email can reset almost every other account.', how: 'Strongest password, passkey/2FA, review recovery address and phone, and check forwarding rules and signed-in devices.' },
  { id: 'location-privacy', title: 'Trim location sharing (maps, fitness, photos)', why: 'Public routes and photo locations draw a map of home, school and routine.', how: 'Make fitness activities private or followers-only, hide start/end points, turn off precise location for apps that do not need it, and strip photo metadata before sharing.' },
  { id: 'old-accounts', title: 'Close or lock old accounts', why: 'Forgotten accounts keep old passwords and personal details long after you stop watching them.', how: 'Search your password manager and email for sign-ups you no longer use; delete what you can, change the password on what you keep.' },
  { id: 'search-yourself', title: 'Search for yourself once in a while', why: 'You should know what a stranger finds first: old profiles, phone numbers, photos.', how: 'Search your name, email and phone in a private window. Tighten or remove what you would not hand to a stranger. This is about your own footprint only.' },
  { id: 'social-audience', title: 'Check who can see your posts and friends list', why: 'Public friends, family and routine details are the raw material for convincing impersonation.', how: 'Friends-only by default, hide the friends list, review tagged posts, and be slow to accept a second account from someone you know.' },
  { id: 'updates', title: 'Keep phone, laptop and browser updated', why: 'Most break-ins use holes that were already fixed.', how: 'Automatic updates on, restart when asked, remove browser extensions you do not recognise.' },
  { id: 'verify-channel', title: 'Agree a verify-another-way habit with family', why: 'A spoofed message or cloned voice falls apart when you call the real number.', how: 'For money or urgency: hang up, call the number you already had, and consider a family code word.' },
];

export function toggleChecklistItem(done: string[], id: string): string[] {
  if (!FOOTPRINT_CHECKLIST.some((i) => i.id === id)) return sanitizeChecklist(done);
  const set = new Set(sanitizeChecklist(done));
  if (set.has(id)) set.delete(id); else set.add(id);
  return FOOTPRINT_CHECKLIST.map((i) => i.id).filter((x) => set.has(x));
}
export function sanitizeChecklist(done: unknown): string[] {
  const valid = new Set(FOOTPRINT_CHECKLIST.map((i) => i.id));
  return Array.isArray(done) ? [...new Set(done.filter((x): x is string => typeof x === 'string' && valid.has(x)))] : [];
}
export function checklistProgress(done: string[]): { done: number; total: number } {
  return { done: sanitizeChecklist(done).length, total: FOOTPRINT_CHECKLIST.length };
}

// ---- leak less: image metadata and export paths ---------------------------

export type StripResult =
  | { ok: true; format: 'jpeg' | 'png'; bytes: Uint8Array; removed: string[] }
  | { ok: false; reason: string };

/**
 * Remove metadata from a share copy of a JPEG or PNG, by ALLOWLIST: only
 * segments/chunks a decoder needs for the pixels (in their exact expected
 * shape) are copied; everything else — EXIF/XMP/comments, unknown APPn or
 * ancillary chunks, ICC profiles (arbitrary text tags ride in them, so
 * colours may shift slightly rather than leak), JFIF thumbnails, segments
 * between scans, and anything trailing after the end of the image — is
 * dropped. Pixel/scan data is copied byte for byte (no re-encode), but
 * scans are parsed (stuffed bytes and restarts only) so a segment hiding
 * after a scan cannot ride through. A file that is not a complete image
 * (JPEG: frame + scan + end; PNG: IHDR first + IDAT + IEND, every CRC
 * checked) is refused rather than passed through as "cleaned". The
 * original file is never modified by this function.
 */
export function stripImageMetadata(input: Uint8Array): StripResult {
  const b = input;
  const refuse = (reason: string): StripResult => ({ ok: false, reason: `${reason} Nothing was changed.` });
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    const out: number[] = [0xff, 0xd8];
    const removed = new Set<string>();
    let i = 2, sawFrame = false, sawScan = false;
    // Frame, tables, restart interval, line count: what pixels need.
    const STRUCTURAL = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, 0xc4, 0xcc, 0xdb, 0xdd, 0xdc]);
    const isFrame = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
    for (;;) {
      if (i + 2 > b.length || b[i] !== 0xff) return refuse('Malformed or truncated JPEG: expected a marker.');
      while (b[i + 1] === 0xff) i++; // fill bytes
      const marker = b[i + 1];
      if (marker === 0xd9) { // end of image: stop here, whatever follows
        if (!sawFrame || !sawScan) return refuse('JPEG has no complete image (missing frame or scan).');
        if (i + 2 < b.length) removed.add('trailing data after the image');
        out.push(0xff, 0xd9);
        return { ok: true, format: 'jpeg', bytes: Uint8Array.from(out), removed: [...removed] };
      }
      if (marker === 0x01) { i += 2; continue; } // TEM, no payload
      if (marker === 0x00 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7))
        return refuse('Malformed JPEG: a scan-only marker outside a scan.');
      if (i + 4 > b.length) return refuse('Truncated JPEG.');
      const len = (b[i + 2] << 8) | b[i + 3];
      if (len < 2 || i + 2 + len > b.length) return refuse('Malformed JPEG segment length.');
      const payload = b.slice(i + 4, i + 2 + len);
      const ascii = (n: number) => String.fromCharCode(...payload.slice(0, n));
      if (marker === 0xda) { // start of scan, then entropy-coded data
        if (!sawFrame) return refuse('JPEG scan before any frame.');
        if (payload.length < 1 || len !== 6 + 2 * payload[0] || payload[0] < 1 || payload[0] > 4)
          return refuse('Malformed JPEG scan header.');
        for (let j = i; j < i + 2 + len; j++) out.push(b[j]);
        i += 2 + len;
        let entropy = 0;
        for (;;) { // copy scan bytes; 0xFF only as stuffing, fill or restart
          if (i >= b.length) return refuse('JPEG scan never ends (no end of image).');
          if (b[i] !== 0xff) { out.push(b[i++]); entropy++; continue; }
          if (i + 1 >= b.length) return refuse('Truncated JPEG scan.');
          const next = b[i + 1];
          if (next === 0x00) { out.push(0xff, 0x00); i += 2; entropy++; continue; }
          if (next === 0xff) { i++; continue; } // fill
          if (next >= 0xd0 && next <= 0xd7) { out.push(0xff, next); i += 2; continue; }
          break; // a real marker: the segment loop judges it (APP1 here drops)
        }
        if (!entropy) return refuse('JPEG scan carries no image data.');
        sawScan = true;
        continue;
      }
      if (STRUCTURAL.has(marker)) {
        if (isFrame(marker)) {
          if (sawFrame) return refuse('JPEG with more than one frame is not cleaned here.');
          if (payload.length < 6 || len !== 8 + 3 * payload[5] || !payload[5]) return refuse('Malformed JPEG frame header.');
          sawFrame = true;
        }
        if (marker === 0xdd && len !== 4) return refuse('Malformed JPEG restart interval.');
        if (marker === 0xdc && len !== 4) return refuse('Malformed JPEG line count.');
        for (let j = i; j < i + 2 + len; j++) out.push(b[j]);
      } else if (marker === 0xe0 && payload.length >= 14 && ascii(5) === 'JFIF\0') {
        // JFIF header only, thumbnail dimensions zeroed: an embedded
        // thumbnail can show the uncropped original.
        if (payload.length > 14) removed.add('embedded thumbnail');
        out.push(0xff, 0xe0, 0, 16, ...payload.slice(0, 12), 0, 0);
      } else if (marker === 0xee && payload.length === 12 && ascii(5) === 'Adobe') {
        for (let j = i; j < i + 2 + len; j++) out.push(b[j]); // colour transform, fixed shape
      } else if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
        removed.add(marker === 0xfe ? 'comment' : marker === 0xe1 ? 'EXIF/XMP'
          : marker === 0xe2 ? 'colour profile (can carry text)' : 'application metadata');
      } else {
        return refuse('JPEG carries a segment this cleaner does not understand, so it will not guess.');
      }
      i += 2 + len;
    }
  }
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && PNG.every((v, i) => b[i] === v)) {
    // Pixels and fixed-shape colour/layout facts only. Text, EXIF, time,
    // ICC (text tags), suggested palettes (names) and every unknown chunk
    // drop. Fixed lengths are checked; a wrong-shaped "safe" chunk is
    // malformed, not a place to hide bytes.
    const FIXED: Record<string, number> = { IHDR: 13, IEND: 0, gAMA: 4, cHRM: 32, sRGB: 1, pHYs: 9, cICP: 4, mDCV: 24, cLLI: 8, acTL: 8, fcTL: 26 };
    const VARIABLE = new Set(['PLTE', 'IDAT', 'tRNS', 'sBIT', 'bKGD', 'hIST', 'fdAT']);
    const out: number[] = [...PNG];
    const removed = new Set<string>();
    let i = 8, chunks = 0, sawIdat = false, idatBytes = 0, ended = false;
    while (i < b.length) {
      if (i + 8 > b.length) return refuse('Truncated PNG.');
      const len = b[i] * 0x1000000 + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
      const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if (!/^[A-Za-z]{4}$/.test(type) || len > 0x7fffffff) return refuse('Malformed PNG chunk.');
      if (i + 12 + len > b.length) return refuse('Truncated PNG chunk.');
      const stated = b[i + 8 + len] * 0x1000000 + (b[i + 9 + len] << 16) + (b[i + 10 + len] << 8) + b[i + 11 + len];
      if (pngCrc(b.slice(i + 4, i + 8 + len)) !== stated) return refuse(`PNG chunk ${type} fails its checksum, so the file is damaged or tampered with.`);
      if (chunks === 0 && type !== 'IHDR') return refuse('PNG does not start with its header chunk.');
      if (type === 'IHDR' && chunks > 0) return refuse('PNG with more than one header chunk.');
      if (type in FIXED && FIXED[type] !== len) return refuse(`Malformed PNG ${type} chunk.`);
      if (type === 'IHDR' && (!b.slice(i + 8, i + 12).some(Boolean) || !b.slice(i + 12, i + 16).some(Boolean)))
        return refuse('PNG header claims a zero-size image.');
      if (type === 'PLTE' && (len % 3 !== 0 || !len)) return refuse('Malformed PNG palette.');
      if (type === 'hIST' && len % 2 !== 0) return refuse('Malformed PNG histogram.');
      if (type === 'sBIT' && (len < 1 || len > 4)) return refuse('Malformed PNG significant-bits chunk.');
      if (type === 'bKGD' && ![1, 2, 6].includes(len)) return refuse('Malformed PNG background chunk.');
      if (type === 'IDAT') { sawIdat = true; idatBytes += len; }
      if (type in FIXED || VARIABLE.has(type)) { for (let j = i; j < i + 12 + len; j++) out.push(b[j]); }
      else removed.add(type === 'eXIf' ? 'EXIF' : type === 'tIME' ? 'timestamp'
        : ['tEXt', 'iTXt', 'zTXt'].includes(type) ? 'text metadata'
        : type === 'iCCP' ? 'colour profile (can carry text)' : `unknown chunk ${type}`);
      chunks++;
      i += 12 + len;
      if (type === 'IEND') { ended = true; break; }
    }
    if (!ended) return refuse('PNG has no end chunk.');
    if (!sawIdat || !idatBytes) return refuse('PNG carries no image data.');
    if (i < b.length) removed.add('trailing data after the image');
    return { ok: true, format: 'png', bytes: Uint8Array.from(out), removed: [...removed] };
  }
  return { ok: false, reason: 'Only JPEG and PNG share copies can be cleaned here. This file was not passed through as cleaned.' };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function pngCrc(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Home-folder paths carry the account name; exports should not. Covers
 * Windows in either slash direction and any case (C:\users\, C:/Users/,
 * Documents and Settings, UNC shares, WSL /mnt/c/), macOS /Users, Linux
 * /home and /var/home, root's home, file:// URLs, ~name/, and names with
 * spaces when a separator shows where the name ends. A path may follow
 * =, [, a quote or a colon, not only whitespace; a web URL's own /home/
 * page is left alone because a letter or slash sits directly before it.
 */
export function redactLocalPaths(text: string): string {
  let s = typeof text === 'string' ? text : '';
  // An account name: one token, plus up to two more words when a path
  // separator proves they belong to the name ("Alice Smith\Docs"), or
  // capitalised words at the end of a bare home path. Ordinary following
  // prose is not swallowed.
  const winToken = String.raw`[^\s\\/:*?"<>|,;]+`;
  const winName = String.raw`(?:${winToken}(?: ${winToken}){0,2}?(?=[\\/])|${winToken}(?: [A-Z][A-Za-z'’-]+){0,2})`;
  const unixToken = String.raw`[^\s\/:"'\x60,;)\]}]+`;
  const unixName = String.raw`(?:${unixToken}(?: ${unixToken}){0,2}?(?=\/)|${unixToken}(?: [A-Z][A-Za-z'’-]+){0,2})`;
  // Folder names match in any case, spelled out per letter so the
  // patterns themselves can stay case-sensitive (a capitalised second
  // word of a name must not match ordinary lowercase prose).
  const ci = (w: string) => [...w].map((c) => (/[a-z]/i.test(c) ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c)).join('');
  const homeDirs = `(?:${ci('Users')}|${ci('Documents and Settings')}|${ci('home')})`;
  // file:// in front of a local home or drive: drop the scheme, let the
  // rules below judge the path itself.
  s = s.replace(/file:\/\/(?:localhost)?(?=\/(?:home|users|root|var\/home|var\/root)\/)/gi, '');
  s = s.replace(/file:\/\/(?:localhost)?\/(?=[A-Za-z]:[\\/])/gi, '');
  // UNC shares, then drive-letter paths, then a drive-relative \Users\.
  s = s.replace(new RegExp(String.raw`\\\\[^\s\\/]+[\\/]+${homeDirs}[\\/]+${winName}`, 'g'), '~');
  s = s.replace(new RegExp(String.raw`(^|[^A-Za-z0-9])[A-Za-z]:[\\/]+${homeDirs}[\\/]+${winName}`, 'g'), '$1~');
  s = s.replace(new RegExp(String.raw`(^|[\s"'(=[{])\\${homeDirs}\\${winName}`, 'g'), '$1~');
  // WSL / Cygwin views of a Windows drive.
  s = s.replace(new RegExp(String.raw`(^|[^\w.\/])\/(?:mnt|cygdrive)\/[A-Za-z]\/${homeDirs}\/${unixName}`, 'g'), '$1~');
  // Unix homes and root's. The prefix may not be a letter, dot or slash,
  // which is what keeps https://example.com/home/page untouched.
  s = s.replace(new RegExp(String.raw`(^|[^\w.\/])\/(?:${ci('home')}|${ci('users')}|var\/${ci('home')}|export\/${ci('home')})\/${unixName}`, 'g'), '$1~');
  s = s.replace(/(^|[^\w.\/])\/(?:root|var\/root|private\/var\/root)(?=\/|$|[^\w.-])/gi, '$1~');
  // ~name/ names the account just as plainly.
  s = s.replace(/(^|[^\w~])~[A-Za-z_][\w.-]*(?=[\/\\])/g, '$1~');
  // The same paths URL-encoded (a query value, a redirect, a log line):
  // %2Fhome%2Falice, C%3A%5CUsers%5Calice, double-encoded %252F too.
  // Only an encoded home shape is touched, so a plain web address and
  // ordinary encoded text stay as they were.
  const eSlash = '%(?:25)?2[fF]', eBack = '%(?:25)?5[cC]', eSep = `(?:${eSlash}|${eBack})`;
  const eToken = String.raw`[^\s\\/:*?"<>|,;%]+`;
  const eName = String.raw`(?:${eToken}(?:%20${eToken}){0,2}?(?=${eSep})|${eToken}(?:%20[A-Z][A-Za-z'’-]+){0,2})`;
  const eHomeDirs = `(?:${ci('Users')}|${ci('Documents')}(?:%20| )${ci('and')}(?:%20| )${ci('Settings')}|${ci('home')})`;
  s = s.replace(new RegExp(String.raw`${eBack}${eBack}[^\s\\/%]+${eSep}+${eHomeDirs}${eSep}+${eName}`, 'g'), '~');
  s = s.replace(new RegExp(String.raw`(^|[^A-Za-z0-9])[A-Za-z](?:%(?:25)?3[aA]|:)${eSep}+${eHomeDirs}${eSep}+${eName}`, 'g'), '$1~');
  s = s.replace(new RegExp(String.raw`${eSlash}(?:${ci('mnt')}|${ci('cygdrive')})${eSlash}[A-Za-z]${eSlash}${eHomeDirs}${eSlash}${eName}`, 'g'), '~');
  s = s.replace(new RegExp(String.raw`${eSlash}(?:${ci('home')}|${ci('users')}|${ci('var')}${eSlash}${ci('home')}|${ci('export')}${eSlash}${ci('home')})${eSlash}${eName}`, 'g'), '~');
  s = s.replace(new RegExp(String.raw`${eSlash}(?:${ci('root')}|${ci('var')}${eSlash}${ci('root')}|${ci('private')}${eSlash}${ci('var')}${eSlash}${ci('root')})(?=${eSlash}|$|[^\w.-])`, 'g'), '~');
  s = s.replace(new RegExp(String.raw`(^|[^\w~])(?:~|%(?:25)?7[eE])[A-Za-z_][\w.-]*(?=${eSep})`, 'g'), '$1~');
  return s;
}
