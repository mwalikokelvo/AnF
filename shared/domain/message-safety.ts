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
  authentication: { spf: AuthResult; dkim: AuthResult; dmarc: AuthResult; source: 'headers-as-provided' | 'not-provided' };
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

/** Why a domain looks like an imitation of a known one, or null. */
export function lookalikeOf(domain: string, knownDomains: string[]): { known: string; why: string } | null {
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
      return { known, why: `"${known}" is only a subdomain label here — the site actually belongs to "${reg}"` };
    if (domainSkeleton(reg) === domainSkeleton(known))
      return { known, why: `"${reg}" is dressed up to read as "${known}" (lookalike letters or letter swaps)` };
    const label = known.split('.')[0];
    if (label.length >= 4 && reg.split('.')[0].includes(label))
      return { known, why: `"${reg}" borrows the name "${label}" but is not "${known}"` };
    const dist = editDistance(reg, known);
    if (dist > 0 && dist <= 2 && known.length >= 6)
      return { known, why: `"${reg}" is ${dist} letter${dist === 1 ? '' : 's'} away from "${known}"` };
  }
  return null;
}

// ---- authentication headers (only what was provided) -----------------------

export function parseAuthentication(headers: string): MessageVerdict['authentication'] {
  const h = cap(headers);
  if (!h.trim()) return { spf: 'unknown', dkim: 'unknown', dmarc: 'unknown', source: 'not-provided' };
  // Unfold continuation lines, then read only Authentication-Results /
  // Received-SPF. Anything absent stays 'unknown' — never inferred.
  const unfolded = h.replace(/\r?\n[ \t]+/g, ' ');
  const authLines = unfolded.split(/\r?\n/).filter((l) => /^authentication-results\s*:/i.test(l)).join('; ');
  const pick = (name: string): AuthResult => {
    const m = authLines.match(new RegExp(`\\b${name}\\s*=\\s*(pass|fail|softfail|neutral|none|temperror|permerror)`, 'i'));
    if (!m) return 'unknown';
    const v = m[1].toLowerCase();
    return v === 'temperror' || v === 'permerror' ? 'unknown' : (v as AuthResult);
  };
  let spf = pick('spf');
  if (spf === 'unknown') {
    const m = unfolded.match(/^received-spf\s*:\s*(pass|fail|softfail|neutral|none)/im);
    if (m) spf = m[1].toLowerCase() as AuthResult;
  }
  return { spf, dkim: pick('dkim'), dmarc: pick('dmarc'), source: 'headers-as-provided' };
}

// ---- the checker -----------------------------------------------------------

const SHORTENERS = new Set(['bit.ly','tinyurl.com','t.co','goo.gl','ow.ly','is.gd','buff.ly','rb.gy','cutt.ly','shorturl.at','tiny.cc','rebrand.ly','bl.ink','s.id']);
const RISKY_EXT = new Set(['exe','scr','com','bat','cmd','ps1','vbs','js','jse','wsf','msi','msp','jar','iso','img','dmg','pkg','deb','rpm','hta','lnk','reg','cpl','gadget','ins','isp','lib','mde','nsh','pif','sct','shb','sys','vb','vbe','vxd','wsc','html','htm','svg']);
const MACRO_EXT = new Set(['docm','xlsm','pptm','dotm','xltm','xlam']);
const URGENCY = /\b(urgent|immediately|act now|within \d+ (?:hours?|minutes?)|account (?:will be |is )?(?:closed|suspended|locked|deleted)|final (?:notice|warning)|expires? (?:today|soon)|verify now|last chance|failure to (?:act|respond))\b/i;
const CREDENTIAL_ASK = /\b(password|passcode|verification code|one[- ]time code|otp|pin number|card number|cvv|social security|sign in to (?:verify|confirm|restore)|confirm your (?:identity|account|details)|update your payment)\b/i;
const MONEY_ASK = /\b(gift cards?|wire transfer|bank transfer|bitcoin|crypto(?:currency)? payment|send (?:me )?money|pay (?:the|this) (?:invoice|fee) (?:now|today)|overdue invoice)\b/i;
const SECRECY = /\b(don'?t tell (?:anyone|anybody)|keep this (?:between us|secret|confidential)|do not (?:call|phone|mention))\b/i;

function domainSignals(domain: string, where: string, known: string[], out: Signal[]): void {
  if (domain.split('.').some((p) => p.startsWith('xn--')))
    out.push({ id: 'punycode', severity: 'medium', detail: `The ${where} domain "${domain}" is punycode (xn--), a common way to hide lookalike letters. Read it letter by letter before trusting it.` });
  else if (/[^\x00-\x7F]/.test(domain))
    out.push({ id: 'non-ascii-domain', severity: 'medium', detail: `The ${where} domain "${domain}" contains non-English letters that can imitate English ones.` });
  const like = lookalikeOf(domain, known);
  if (like) out.push({ id: 'lookalike-domain', severity: 'high', detail: `The ${where} looks like an imitation: ${like.why}.` });
}

export function checkMessage(input: MessageInput, options: SafetyOptions = {}): MessageVerdict {
  const known = (options.knownDomains ?? []).map((d) => cap(d).trim().toLowerCase()).filter(Boolean).slice(0, 100);
  const signals: Signal[] = [];
  const notChecked: string[] = [];
  const from = input.from ? parseMailbox(input.from) : null;
  const replyTo = input.replyTo ? parseMailbox(input.replyTo) : null;
  const body = cap(input.body);
  const subject = cap(input.subject);
  const links: MessageLink[] = [...(input.links ?? []).slice(0, 100)];
  if (!links.length && body) {
    for (const m of body.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) links.push({ href: m[0] });
  }
  const attachments = (input.attachments ?? []).slice(0, 50).map((a) => cap(a).trim()).filter(Boolean);
  const authentication = parseAuthentication(input.headers ?? '');

  if (input.from && !from) signals.push({ id: 'unparseable-from', severity: 'medium', detail: 'The sender address could not be read as a normal email address. That alone is worth a pause.' });
  if (!input.from) notChecked.push('sender address (not provided)');
  if (authentication.source === 'not-provided') notChecked.push('SPF/DKIM/DMARC (no headers provided — unknown, not a pass)');
  if (!known.length) notChecked.push('lookalikes of your real banks/school/services (no known domains listed yet)');
  if (!links.length) notChecked.push('links (none provided or found in the text)');

  if (from) {
    domainSignals(from.domain, 'sender', known, signals);
    // Display name carrying a different address/domain than the real one.
    const inName = from.display.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:[\w-]+\.)+(?:com|net|org|edu|gov|io|co|ke|info|biz)\b/i)?.[0]?.toLowerCase();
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
    domainSignals(replyTo.domain, 'reply-to', known, signals);
    signals.push({ id: 'reply-to-mismatch', severity: 'medium', detail: `Replies would go to ${replyTo.address}, not to the sender's domain (${from.domain}). Legitimate mail sometimes does this; phishing relies on it.` });
  }

  for (const [name, result] of Object.entries(authentication).filter(([k]) => k !== 'source') as [string, AuthResult][]) {
    if (result === 'fail') signals.push({ id: `${name}-fail`, severity: 'high', detail: `${name.toUpperCase()} failed in the headers you pasted: the receiving server could not confirm this really came from the claimed domain.` });
    else if (result === 'softfail' || result === 'none') signals.push({ id: `${name}-weak`, severity: 'low', detail: `${name.toUpperCase()} was "${result}" in the headers you pasted — weak or missing proof of origin.` });
  }
  if (authentication.spf === 'pass' && authentication.dkim === 'pass' && authentication.dmarc === 'pass')
    signals.push({ id: 'auth-pass', severity: 'info', detail: 'SPF, DKIM and DMARC all passed in the headers as provided. That proves the domain sent it — not that the domain is the one you think it is, and not that a real account was not taken over.' });

  for (const link of links) {
    const href = cap(link.href).trim();
    let url: URL | null = null;
    try { url = new URL(href); } catch { /* handled below */ }
    if (!url) { signals.push({ id: 'unparseable-link', severity: 'low', detail: `A link could not be read as a normal web address: ${href.slice(0, 80)}` }); continue; }
    if (!/^https?:$/.test(url.protocol)) { signals.push({ id: 'odd-link-scheme', severity: 'high', detail: `A link uses ${url.protocol} instead of a web address. Do not open it.` }); continue; }
    const host = url.hostname.toLowerCase();
    if (url.username || url.password) signals.push({ id: 'link-credentials', severity: 'high', detail: `A link hides its real destination before an "@": it actually goes to ${host}, whatever the first part says.` });
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) signals.push({ id: 'ip-link', severity: 'medium', detail: `A link goes to a raw IP address (${host}) instead of a named site.` });
    if (SHORTENERS.has(registrableDomain(host))) signals.push({ id: 'shortened-link', severity: 'medium', detail: `A shortened link (${host}) hides where it really goes until you open it.` });
    if (url.protocol === 'http:') signals.push({ id: 'http-link', severity: 'low', detail: `A link to ${host} is plain http, not encrypted. Never type a password there.` });
    domainSignals(host, 'link', known, signals);
    const text = cap(link.text).trim().toLowerCase();
    const textDomain = text.match(/(?:https?:\/\/)?((?:[\w-]+\.)+(?:com|net|org|edu|gov|io|co|ke|info|biz))\b/)?.[1];
    if (textDomain && registrableDomain(textDomain) !== registrableDomain(host))
      signals.push({ id: 'link-text-mismatch', severity: 'high', detail: `A link says "${link.text}" but actually goes to ${host}.` });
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

  const score = signals.reduce((n, s) => n + (s.severity === 'high' ? 3 : s.severity === 'medium' ? 2 : s.severity === 'low' ? 1 : 0), 0);
  const anything = Boolean(from || links.length || attachments.length || authentication.source !== 'not-provided' || body.trim() || subject.trim());
  const verdict: MessageVerdict['verdict'] = !anything ? 'unknown'
    : signals.some((s) => s.severity === 'high') && score >= 5 ? 'likely-phishing'
    : score >= 2 ? 'suspicious'
    : score === 1 ? 'suspicious'
    : 'no-signals-found';
  const summary = verdict === 'unknown' ? 'Not enough was provided to check anything. Unknown is not safe.'
    : verdict === 'likely-phishing' ? 'Likely phishing. Do not click, open, reply or pay. If it might be real, reach the sender through a contact you already had.'
    : verdict === 'suspicious' ? 'Suspicious. Slow down and confirm through a contact you already had before clicking, opening or paying anything.'
    : 'No warning signs were found in what was provided. That is not a promise it is safe — a taken-over real account passes every check here.';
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
 * Remove EXIF/XMP/comments/text chunks from a share copy of a JPEG or PNG.
 * Pixel data is copied byte for byte (no re-encode). Anything malformed or
 * in another format is refused rather than passed through as "cleaned" —
 * the original file is never modified by this function.
 */
export function stripImageMetadata(input: Uint8Array): StripResult {
  const b = input;
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    const out: number[] = [0xff, 0xd8]; const removed: string[] = [];
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) return { ok: false, reason: 'Malformed JPEG: expected a marker. Nothing was changed.' };
      let marker = b[i + 1];
      while (marker === 0xff) { i++; marker = b[i + 1]; }
      if (marker === 0xd9) { out.push(0xff, 0xd9); return { ok: true, format: 'jpeg', bytes: Uint8Array.from(out), removed }; }
      if (marker === 0xda) { // start of scan: the rest is image data + EOI
        for (; i < b.length; i++) out.push(b[i]);
        return { ok: true, format: 'jpeg', bytes: Uint8Array.from(out), removed };
      }
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { out.push(0xff, marker); i += 2; continue; }
      if (i + 4 > b.length) return { ok: false, reason: 'Truncated JPEG. Nothing was changed.' };
      const len = (b[i + 2] << 8) | b[i + 3];
      if (len < 2 || i + 2 + len > b.length) return { ok: false, reason: 'Malformed JPEG segment length. Nothing was changed.' };
      const segment = b.slice(i, i + 2 + len);
      // APP1 = EXIF/XMP, APP12/APP13 = camera/Photoshop notes, COM = comment.
      // APP0 (JFIF), APP2 (ICC colour) and APP14 (Adobe colour) stay, so the
      // picture still displays with the right colours.
      if (marker === 0xe1 || marker === 0xec || marker === 0xed || marker === 0xfe)
        removed.push(marker === 0xfe ? 'comment' : marker === 0xe1 ? 'EXIF/XMP' : 'camera notes');
      else for (const byte of segment) out.push(byte);
      i += 2 + len;
    }
    return { ok: false, reason: 'JPEG ended without image data. Nothing was changed.' };
  }
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && PNG.every((v, i) => b[i] === v)) {
    const out: number[] = [...PNG]; const removed: string[] = [];
    let i = 8; let ended = false;
    while (i + 8 <= b.length) {
      const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
      const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      if (i + 12 + len > b.length) return { ok: false, reason: 'Truncated PNG chunk. Nothing was changed.' };
      if (['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME'].includes(type)) removed.push(type === 'eXIf' ? 'EXIF' : type === 'tIME' ? 'timestamp' : 'text metadata');
      else for (let j = i; j < i + 12 + len; j++) out.push(b[j]);
      i += 12 + len;
      if (type === 'IEND') { ended = true; break; }
    }
    if (!ended) return { ok: false, reason: 'PNG has no end chunk. Nothing was changed.' };
    return { ok: true, format: 'png', bytes: Uint8Array.from(out), removed };
  }
  return { ok: false, reason: 'Only JPEG and PNG share copies can be cleaned here. This file was not passed through as cleaned.' };
}

/** Home-folder paths carry the account name; exports should not. */
export function redactLocalPaths(text: string): string {
  return (typeof text === 'string' ? text : '')
    .replace(/[A-Za-z]:\\Users\\[^\\\s"']+/g, '~')
    .replace(/(^|[\s"'(])\/(?:home|Users)\/[^/\s"']+/g, '$1~')
    .replace(/\\\\[^\\\s"']+\\Users\\[^\\\s"']+/g, '~');
}
