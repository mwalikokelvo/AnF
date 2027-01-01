// Auto-update popup, shared by the desktop workspace and Android.
// User decisions Dec 22 + 31, 2026: the app checks on launch, on close
// (window hidden to tray / app backgrounded) and every 6 hours, and
// pops this screen up by itself, so nobody has to follow releases by hand.
// Checking is automatic; downloading and opening an installer are still the
// user's own taps, and a failed check (offline, rate-limited, malformed)
// is silent and never blocks use. Contract: docs/UPDATE-CONTRACT.md.
import {h} from '../views/dom';
import './update-popup.css';

export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;
/** A close check this soon after the last check would only repeat it. */
export const UPDATE_CLOSE_CHECK_MIN_MS = 15 * 60 * 1000;
const PREFS_KEY = 'anf-update-popup';
const NOTES_LIMIT = 240; // What's new: at most 3 short bullets, never a wall

export type UpdateOffer = {
  current: string;
  latest: string;
  /** The picker already proved this is newer than the installed build
   *  identity — including plain-over-preview of the same base, and the
   *  once-offer to a pre-stamp install whose identity is unknown, where
   *  `current` can only report the plain base and version comparison alone
   *  would wrongly suppress the popup. Skip/snooze still apply. */
  newer?: boolean;
  publishedAt?: string | null;
  notes?: string | null;
  /** This device's platform ('Android' | 'Windows' | 'Linux' | 'macOS'):
   *  What's new and install words are for this platform only. */
  platform?: string | null;
  /** e.g. "100 MB" — shown before any download tap, always. */
  sizeLabel?: string | null;
  actionLabel?: string;
  progressLabel?: string;
  /** False when no verified file exists for this machine: Download is
   *  shown disabled with `notice` up front, never a browser reroute. */
  downloadable?: boolean;
  /** Honest one-liner shown before any tap (no-file / manual answer). */
  notice?: string;
  /** Folded secondary detail (filename, checksum, publisher, previous
   *  version, full notes) — decluttered, never deleted. */
  fileName?: string | null;
  digest?: string | null;
  previousVersion?: string | null;
  detail?: string | null;
};
export type UpdateStep = {
  message: string;
  guidance?: string;
  /** A further explicit tap, e.g. "Open installer" after a verified download. */
  next?: {label: string; run: () => Promise<string>};
};
export type UpdateProgress = {phase: string; done: number; total: number};
export type UpdateCheckResult = {
  offer: UpdateOffer;
  /** One tap downloads in-app; report bytes through onProgress. */
  update: (onProgress?: (p: UpdateProgress) => void) => Promise<UpdateStep>;
  /** Pause the in-app download; what arrived is kept for Resume. */
  pause?: () => Promise<void>;
  /** Cancel the in-app download when a surface can tell it from Pause;
   *  what arrived is still kept for Resume. Falls back to pause. */
  cancel?: () => Promise<void>;
};
export type UpdatePrefs = {skipped?: string; snoozedVersion?: string; snoozeUntil?: number};
export type PrefsStorage = {getItem(key: string): string | null; setItem(key: string, value: string): void};

/** Decimal megabytes, the way release pages and data plans count them. */
export function formatSize(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  const mb = bytes / 1_000_000;
  return mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

type Semver = {core: [number, number, number]; pre: string[]};
/** Strict-enough semver: optional leading v, build metadata ignored. */
function parseSemver(value: string): Semver | null {
  const text = value.trim().replace(/^v/, '').split('+')[0];
  const [coreText, ...preParts] = text.split('-');
  const core = coreText.split('.');
  if (core.length !== 3 || core.some(p => !/^\d+$/.test(p))) return null;
  const pre = preParts.length ? preParts.join('-').split('.') : [];
  if (pre.some(p => !/^[0-9A-Za-z-]+$/.test(p))) return null;
  return {core: [Number(core[0]), Number(core[1]), Number(core[2])], pre};
}

/** -1, 0 or 1; null when either side is not a version. A prerelease is
 *  older than the release it leads to (1.0.0-beta < 1.0.0). */
export function compareVersions(a: string, b: string): number | null {
  const left = parseSemver(a), right = parseSemver(b);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i++) if (left.core[i] !== right.core[i]) return left.core[i] < right.core[i] ? -1 : 1;
  if (!left.pre.length || !right.pre.length) return left.pre.length === right.pre.length ? 0 : left.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i++) {
    const x = left.pre[i], y = right.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x), yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) < Number(y) ? -1 : 1;
    if (xn !== yn) return xn ? -1 : 1; // numeric identifiers sort before alphanumeric
    return x < y ? -1 : 1;
  }
  return 0;
}

export function parsePrefs(raw: string | null): UpdatePrefs {
  try {
    const value = JSON.parse(raw || '{}') as UpdatePrefs;
    const prefs: UpdatePrefs = {};
    if (typeof value.skipped === 'string') prefs.skipped = value.skipped;
    if (typeof value.snoozedVersion === 'string') prefs.snoozedVersion = value.snoozedVersion;
    if (typeof value.snoozeUntil === 'number') prefs.snoozeUntil = value.snoozeUntil;
    return prefs;
  } catch { return {}; }
}

function defaultStorage(): PrefsStorage | null {
  try { return localStorage; } catch { return null; }
}
export function loadPrefs(storage: PrefsStorage | null = defaultStorage()): UpdatePrefs {
  try { return parsePrefs(storage?.getItem(PREFS_KEY) ?? null); } catch { return {}; }
}
export function savePrefs(prefs: UpdatePrefs, storage: PrefsStorage | null = defaultStorage()): void {
  try { storage?.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* not remembered this time */ }
}

/** Pop only for a genuinely newer version the user has not skipped, and not
 *  during a snooze of that version. A newer version than the skipped or
 *  snoozed one always pops again. */
export function shouldShowUpdate(offer: UpdateOffer, prefs: UpdatePrefs, now: number): boolean {
  if (offer.newer === false) return false;
  if (offer.newer !== true) {
    const newer = compareVersions(offer.latest, offer.current);
    if (newer === null || newer <= 0) return false;
  }
  if (prefs.skipped && (compareVersions(offer.latest, prefs.skipped) ?? 1) <= 0) return false;
  if (prefs.snoozedVersion && prefs.snoozeUntil && now < prefs.snoozeUntil
      && (compareVersions(offer.latest, prefs.snoozedVersion) ?? 1) <= 0) return false;
  return true;
}

const PLATFORM_ALIASES: Record<string, string> = {
  android: 'android', windows: 'windows', win32: 'windows', linux: 'linux',
  ubuntu: 'linux', debian: 'linux', fedora: 'linux', arch: 'linux',
  macos: 'macos', mac: 'macos', darwin: 'macos', ios: 'ios', chromeos: 'chromeos',
  win: 'windows', pc: 'windows', desktop: 'windows', mobile: 'android',
  cros: 'chromeos', chromebook: 'chromeos',
  iphone: 'ios', ipad: 'ios', win10: 'windows', win11: 'windows',
  windows10: 'windows', windows11: 'windows',
};
const canonPlatform = (value?: string | null): string => {
  const key = (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // A versioned spelling is its platform: "Win 11", "Win-11", "Android 14".
  return PLATFORM_ALIASES[key] ?? PLATFORM_ALIASES[key.replace(/\d+$/, '')] ?? '';
};
// Ambiguous aliases (desktop/mobile/pc/win) name a platform only in a
// heading or label: in a feature line they are ordinary words ("Shared
// desktop fix", "Win back your mornings") and must not drop the bullet.
const AMBIGUOUS_ALIAS = new Set(['desktop', 'mobile', 'pc', 'win']);
const platformsIn = (text: string, body = false): Set<string> => new Set(
  // "Win 11" / "Win-11" / "Windows 10" name Windows outright, even in a
  // body line where a bare "win" is an ordinary word.
  [...text.toLowerCase().replace(/\bwin(?:dows)?[ -](1[01])\b/g, 'win$1')
    .matchAll(/[a-z][a-z0-9]*/g)]
    .filter(m => !body || !AMBIGUOUS_ALIAS.has(m[0]))
    .map(m => canonPlatform(m[0])).filter(Boolean));
// Hard walls: never a What's-new bullet, whatever the platform.
const NOTE_WALL = /\b(checksums?|sha-?(?:1|224|256|384|512)\w*|md5|signatures?|unsigned|notar\w+|gatekeeper|smartscreen|licen[cs]es?|copyright|eula|tarball|appimage|apk|sideload\w*)\b|©|\bhash(?:es)?\s*(?::|is|was|for)\b|\brelease assets\b|^assets\s*:|\bfull changelog\b|\.(?:apk|exe|dmg|msi|deb|rpm|appimage|tar\.gz|tgz|zip|pkg)\b/i;
// Instructional download/install/verify lines are walls; feature lines that
// merely mention downloading/installing ("Download manager resumes") stay.
const NOTE_INSTRUCTION = /^(?:please\s+)?(?:download|install|uninstall|extract|upgrade|update)\s+(?:the|it|anf|now|from|for|over|to)\b|\b(?:download|install|uninstall)\s+(?:the|it|from|for|over)\b|\brun\s+the\b|\bverify\s+(?:the\s+)?(?:checksum|download|file|signature|sha|hash)\b|\bsetup\s+wizard\b/i;
const NOTE_SKIP_HEAD = /\b(?:downloads?|installs?|installation|uninstall|checksums?|sha-?\d+\w*|sha|verify|assets|licen[cs]e|changelog|upgrade|requirements)\b|how to update|getting started/i;
// A bare heading with no markdown marks ("Download instructions for
// Windows", "For Android only", "SHA256SUMS"): heading words only, at
// most five, never a list item or a sentence — so a short feature line
// ("Faster sync", "- Download manager resumes") is never eaten as one.
const NOTE_BARE_HEAD_WORD = /^(?:downloads?|installs?|installation|uninstall|checksums?|sha-?\d+\w*|sha|signatures?|licen[cs]e|copyright|assets|files?|release|instructions?|verification|verify|guide|steps?|notes?|requirements|upgrade|changelog|for|only|and|on|the|apps?|devices?|what'?s|new|changes|fixes|updates?|improvements?|users?)$/i;
const isBareHeading = (line: string): boolean => {
  if (/^(?:[-*•+]|\d+[.)])\s/.test(line) || /[.!]$/.test(line)) return false;
  const words = line.split(/\s+/);
  if (words.length > 5) return false;
  if (!words.every(w => NOTE_BARE_HEAD_WORD.test(w) || canonPlatform(w) || /^\d+$/.test(w))) return false;
  return NOTE_SKIP_HEAD.test(line) || platformsIn(line).size > 0
    || /^(?:what'?s new|changes|fixes|release notes)$/i.test(line);
};
// An emphasised line is a heading when its words are heading words: a
// platform/skip section, a bare heading, or a short generic subheading.
// An italic-only feature line ("*Faster wake word*") is none of those and
// stays a bullet; a bold-only line is a heading by convention (below).
const isHeadingLike = (line: string): boolean => {
  const text = line.replace(/\s*[:.]$/, '').trim();
  if (!text || text.split(/\s+/).length > 6) return false;
  return isBareHeading(text) || NOTE_SKIP_HEAD.test(text)
    || platformsIn(text).size > 0
    || /^(?:what'?s new|what changed|release notes|changes|fixes|improvements?)$/i.test(text);
};

/** What's new, brief and plain: at most 3 short bullets (<=240 chars total)
 *  for THIS platform. Release bodies are markdown walls with every
 *  platform's instructions; none of that reaches the popup — headings
 *  (ATX, setext, bold, label), links, images, code, tables, other
 *  platforms' sections/lines and download/checksum/licence walls are
 *  dropped, markdown marks stripped. A line naming this platform (even
 *  beside another) is kept; with no known platform only generic lines
 *  show. Text only, never HTML. */
export function briefNotes(notes: string | null | undefined, platform?: string | null): string[] {
  const own = canonPlatform(platform);
  const ownNotes: string[] = [], genericNotes: string[] = [];
  const seen = new Set<string>();
  // Section stack by heading level: a deeper generic heading inherits its
  // parent platform/skip section instead of leaking it as generic.
  let stack: {level: number; section: string; structural: boolean}[] = [];
  // <details> scopes: closing one restores the parent section, so a
  // skipped/other-platform child never leaks into (or eats) its parent.
  // Matching closes are pre-scanned: a heading inside a details that
  // actually closes nests under its summary whatever its form or
  // structural level, so it can never evict summary+parent and leak.
  // Only an unclosed details can be ended by a structural sibling
  // (at/above the parent level, or peer of a top-level summary) —
  // the omitted-close rescue for the next genuine section.
  let detailsStack: typeof stack[] = [];
  let detailsFloors: {parent: number; summary: number; matched: boolean}[] = [];
  let pendingClose = 0;
  let fence = '';
  const isIndentedCode = (raw: string) =>
    /^(?: {4}|\t)/.test(raw) && !/^\s*(?:[-*•]|\d+[.)])\s/.test(raw);
  const isTableRow = (line: string) =>
    line.includes('|') && (line.startsWith('|') || /\s\|\s/.test(line));
  const isFootnoteDef = (line: string) => /^\[[^\]]+\]:/.test(line);
  // Comment strip to a fixpoint: one pass can reintroduce "<!--"
  // ("<<!-- -->!-- x -->" -> "<!-- x -->"), leaking the comment body.
  const stripComments = (s: string): string => {
    let cur = s, prev = '';
    do {
      prev = cur;
      cur = cur.replace(/<!--[\s\S]*?-->/g, '');
    } while (cur !== prev);
    return cur;
  };
  // Details tags inside code spans or comments are mentions, not scopes.
  // Both strips repeat: removing one can re-form the other around a tag.
  const detailsTokens = (line: string) => {
    let cur = line, prev = '';
    do {
      prev = cur;
      cur = stripComments(cur).replace(/`[^`]*`/g, '');
    } while (cur !== prev);
    return cur.match(/<details\b[^>]*>|<\/details\s*>/gi) || [];
  };
  // Split details/summary tags onto their own lines so same-line order
  // is honoured (summary before an HTML heading; a close before a
  // heading makes that heading genuinely outside). Fenced, indented,
  // table and footnote lines stay whole, as do guarded tag mentions.
  const lines: string[] = [];
  let expandFence = '';
  for (const raw of (notes || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const fenceMark = /^(```|~~~)/.exec(line)?.[1];
    if (fenceMark) {
      expandFence = expandFence === fenceMark ? '' : fenceMark;
      lines.push(raw); continue;
    }
    if (expandFence || !/<\/?details\b|<summary\b/i.test(raw)
        || isIndentedCode(raw) || isTableRow(line) || isFootnoteDef(line)
        || /`[^`]*<\/?(?:details|summary)\b|<!--[^>]*<\/?(?:details|summary)\b/i.test(line)) {
      lines.push(raw); continue;
    }
    lines.push(...raw.split(
      /(<\/?details\b[^>]*>|<summary\b[^>]*>[\s\S]*?<\/summary\s*>|<\/summary\s*>)/gi)
      .filter(part => /[A-Za-z0-9]/.test(part)));
  }
  // Pre-scan: which opens have a matching close (nesting-aware, and
  // skipping exactly the lines the main loop skips before counting).
  const matchedOpens = new Set<number>();
  const openIds: number[] = [];
  let scanFence = '', nextOpenId = 0;
  for (const raw of lines) {
    const line = raw.trim();
    const fenceMark = /^(```|~~~)/.exec(line)?.[1];
    if (fenceMark) { scanFence = scanFence === fenceMark ? '' : fenceMark; continue; }
    if (scanFence || !line || isIndentedCode(raw) || isTableRow(line)
        || isFootnoteDef(line)) continue;
    for (const token of detailsTokens(line)) {
      if (token.startsWith('</')) {
        const id = openIds.pop();
        if (id !== undefined) matchedOpens.add(id);
      } else openIds.push(nextOpenId++);
    }
  }
  let openId = 0;
  let pendingSummary = false; // <summary> opened, its words on a later line
  for (let i = 0; i < lines.length; i++) {
    if (pendingClose) {
      while (pendingClose-- > 0 && detailsStack.length) {
        stack = detailsStack.pop()!; detailsFloors.pop();
      }
      pendingClose = 0;
    }
    const raw = lines[i];
    let line = raw.trim();
    const fenceMark = /^(```|~~~)/.exec(line)?.[1];
    if (fenceMark) { fence = fence === fenceMark ? '' : fenceMark; continue; }
    if (fence || !line) continue;
    if (isIndentedCode(raw)) continue; // indented code
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) continue; // rule / setext underline
    if (isTableRow(line)) continue; // table row
    if (isFootnoteDef(line)) continue; // footnote / reference definition
    line = stripComments(line).trim(); // comments are not notes
    if (!line) continue;
    // Heading? ATX (space optional), setext, emphasised-only, or a bare
    // label. A blockquote mark does not hide a heading from the rules.
    // Emphasis unwraps repeatedly with matching markers, so bold, italic,
    // bold-italic (***Windows***, **_Windows_**, *_Windows_*) and a
    // trailing colon/period ("**Windows** :", "**Windows**.") are all
    // the same heading; the italic strip must never eat bold markers or
    // a two-span feature line ("*Faster* wake *word*").
    const tokens = detailsTokens(line);
    const detailsOpens = tokens.filter(t => !t.startsWith('</')).length;
    const detailsCloses = tokens.length - detailsOpens;
    for (let d = 0; d < detailsOpens; d++) {
      detailsStack.push([...stack]);
      const parent = stack.length ? stack[stack.length - 1].level : 0;
      detailsFloors.push({parent, summary: parent, matched: matchedOpens.has(openId++)});
    }
    if (detailsCloses && /^(?:\s*<\/?details\b[^>]*>)+\s*$/i.test(line)) {
      pendingSummary = false;
      for (let d = 0; d < detailsCloses && detailsStack.length; d++) {
        stack = detailsStack.pop()!; detailsFloors.pop();
      }
      continue;
    }
    if (detailsCloses) pendingClose += detailsCloses;
    // Strip tags to a fixpoint and drop stray angle brackets: brief
    // text can never carry markup, however it was nested or encoded.
    let rawBare = line.replace(/^(?:>\s?)+/, '');
    for (let prev = ''; prev !== rawBare;) {
      prev = rawBare;
      rawBare = rawBare.replace(/<\/?(?:h[1-6]|summary|details|p|div|strong|b|em|i)[^>]*>/gi, '');
    }
    rawBare = rawBare.replace(/[<>]/g, '').trim();
    let bare = rawBare, boldLike = false, emphasised = false;
    for (;;) {
      const m = /^(\*\*\*|___|\*\*|__|\*|_)(.+?)\1\s*[:.]?$/.exec(bare);
      if (!m || m[2].includes(m[1])) break; // two spans: not one heading
      emphasised = true;
      if (m[1].length >= 2) boldLike = true;
      bare = m[2].trim();
    }
    // Two emphasised spans ("**Windows** **only**") or a list item that
    // is only an emphasised heading ("- **Windows**"): heading only when
    // the stripped words are heading words, never a feature bullet.
    const stripped = rawBare.replace(/^(?:[-*•+]|\d+[.)])\s+/, '')
      .replace(/(\*\*\*|___|\*\*|__)/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[:.])/g, '$1$2')
      .replace(/\s+/g, ' ').trim();
    const listItem = /^(?:[-*•+]|\d+[.)])\s/.test(rawBare);
    const spanHead = /[*_]/.test(rawBare) && stripped !== rawBare && !stripped.includes('*')
      && isHeadingLike(stripped)
      && (!listItem || stripped.split(/\s+/).every(w =>
        NOTE_BARE_HEAD_WORD.test(w) || canonPlatform(w)));
    let head: string | null = null, level = 2, structural = false, isSummary = false;
    const atx = /^(#{1,6})\s*(.+?)\s*#*$/.exec(rawBare);
    const htmlHead = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/i.exec(line);
    const summary = /<summary\b[^>]*>([\s\S]*?)<\/summary>/i.exec(line);
    const innerText = (html: string) => {
      let text = html;
      for (let prev = ''; prev !== text;) { prev = text; text = text.replace(/<[^>]+>/g, ''); }
      return text.replace(/[*_`<>]/g, '').trim();
    };
    if (htmlHead && /[A-Za-z]/.test(htmlHead[2])) {
      level = Number(htmlHead[1]); head = innerText(htmlHead[2]); structural = true;
    }
    else if (atx && /[A-Za-z]/.test(atx[2])) { level = atx[1].length; head = atx[2]; structural = true; }
    else if (summary && /[A-Za-z]/.test(summary[1])) { head = innerText(summary[1]); isSummary = true; }
    else if (i + 1 < lines.length && /^(?:=+|-+)$/.test(lines[i + 1].trim())
        && !listItem) {
      // Setext is a markdown heading form, not a structural reset: it
      // must never evict a ## skip/other parent (level set below).
      level = lines[i + 1].trim().startsWith('=') ? 1 : 2; head = bare; i++;
    }
    else if (boldLike && bare.length <= 60 && !/[.!]$/.test(bare)) head = bare;
    else if (/^[A-Za-z][\w /&+'-]{0,40}:$/.test(bare)) head = bare;
    else if (isBareHeading(bare)) head = bare;
    else if (emphasised && isHeadingLike(bare)) head = bare;
    else if (spanHead) head = stripped;
    // A summary whose words sit on their own line ("<summary>\nDownload")
    // is still the summary section, so its floor is set from those words.
    const summaryOpen = /<summary\b[^>]*>/i.test(line);
    const summaryClose = /<\/summary\s*>/i.test(line);
    if ((pendingSummary || summaryOpen) && !summaryClose && /[A-Za-z]/.test(bare)) {
      if (head === null) head = bare.replace(/^(?:[-*•+]|\d+[.)])\s+/, '');
      isSummary = true;
    }
    if (summaryOpen && !summaryClose && !isSummary) pendingSummary = true;
    if (isSummary || summaryClose) pendingSummary = false;
    if (head !== null) {
      const named = platformsIn(head);
      let section: string;
      if (NOTE_SKIP_HEAD.test(head) && !/\b(?:improvements?|fixes|changes)\b/i.test(head)) section = 'skip';
      else if (named.size && own && named.has(own)) section = own;
      else if (named.size) section = 'other';
      else section = ''; // generic
      // A document-level generic heading ("What's new") is a peer only
      // of a plain/bold/HTML/details heading before it ("**Download** …
      // **What's new**", "SHA256SUMS … Release notes …"). Under a
      // structural (##) parent every non-ATX form — bold, italic,
      // label, bare, setext, <summary>/<strong> — nests and inherits
      // that parent, so it can never evict or reset a skip/other
      // section ("## Download / **What's new**" stays skipped, and a
      // generic <details> child of "## Windows" stays Windows-only).
      const docGeneric = !section
        && /^(?:what'?s new|what changed|release notes)\s*:?$/i.test(head.trim());
      if (!structural && stack.length) {
        const top = stack[stack.length - 1];
        level = top.structural || (!section && !docGeneric)
          ? top.level + 1 : top.level;
      }
      // Inside a closed <details> no heading — bold, ATX, HTML, label,
      // summary itself, structural at any level — evicts the
      // parent/summary section: it nests under the summary
      // ("## Windows <details><summary>Download</summary> ## What's
      // new" stays skipped, parent restored at the close). Peer
      // headings created inside still scope each other. An unclosed
      // details keeps the sibling exit: a structural heading at/above
      // the parent (or peer of a top-level summary) ends it, so the
      // next genuine section is not eaten; deeper headings nest.
      while (detailsFloors.length) {
        const top = detailsFloors[detailsFloors.length - 1];
        if (isSummary || top.matched) {
          level = Math.max(level, top.summary + 1); break;
        }
        if (structural && level <= (top.parent || top.summary)) {
          stack = detailsStack.pop()!; detailsFloors.pop(); continue;
        }
        if (structural) level = Math.max(level, top.summary + 1);
        break;
      }
      stack = stack.filter(e => e.level < level);
      // A skipped ancestor (Download/Checksums/Licence) stays skipped
      // through every deeper heading, platform-named or not.
      if (stack.some(e => e.section === 'skip')) section = 'skip';
      else if (!section && stack.length) section = stack[stack.length - 1].section;
      stack.push({level, section, structural});
      if (isSummary && detailsFloors.length)
        detailsFloors[detailsFloors.length - 1].summary = level;
      continue;
    }
    const section = stack.length ? stack[stack.length - 1].section : '';
    let clean = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')            // images
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')        // links keep their words
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')       // reference links
      .replace(/https?:\/\/\S+/g, '').replace(/\bwww\.\S+/g, '') // bare URLs
      .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m =>
        ({'&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' '}[m] ?? m));
    // Tags (comments included) stripped to a fixpoint, stray brackets
    // dropped: encoded or nested markup stays plain text, never HTML.
    for (let prev = ''; prev !== clean;) {
      prev = clean;
      clean = clean.replace(/<[^>]+>/g, '');
    }
    clean = clean.replace(/[<>]/g, '').trimStart()
      .replace(/^(?:>\s?)+/, '')
      .replace(/^(?:[-*•–]|\d+[.)])\s+/, '')           // bullet / number mark
      .replace(/^\[[ xX]\]\s+/, '')                    // task checkbox
      .replace(/(\*\*|__|~~|`)/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || NOTE_WALL.test(clean) || NOTE_INSTRUCTION.test(clean)) continue;
    if (section === 'skip') continue; // download/checksum/licence walls never leak
    // A platform-labelled line overrides its section; unlabelled lines
    // obey it (other-platform sections never leak).
    // "Android:", "For Android only:", "On Windows:", "Windows app:",
    // "- iPhone:", "- Win11:", "Win 11:", "Win-10:" — a platform label,
    // however spelled, versioned spellings included.
    const labelled = /^(?:(?:on|for)\s+)?([a-z][a-z0-9]*(?:[ -]?\d+)?)(?:\s+(?:app|only))?(?:\s+only)?:\s+(.+)$/i.exec(clean);
    const labelPlatform = labelled ? canonPlatform(labelled[1]) : '';
    if (!labelPlatform && (section === 'other'
        || (section && own && section !== own))) continue;
    if (/^v?\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(clean)) continue; // version-only
    if (/^[0-9a-f]{64}$/i.test(clean)) continue; // bare checksum hex
    if (/^[\d.,]+\s*(?:KB|MB|GB)$/i.test(clean)) continue;        // size-only
    // "Android: faster sync" is that platform's line; strip its label.
    let lineOwn = !!section && section === own;
    if (labelled && labelPlatform) {
      if (canonPlatform(labelled[1]) !== own) continue;
      clean = labelled[2].trim();
      lineOwn = true;
    } else if (!lineOwn) {
      const named = platformsIn(clean, true);
      // Other-platform line: dropped unless it also names this platform.
      // Inside this platform's own section the section already decided:
      // "Shared desktop fix" under "## Windows & Linux" stays for Linux.
      if (named.size && !(own && named.has(own))) continue;
      if (own && named.has(own)) lineOwn = true;
    }
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (clean.length > 90) clean = `${clean.slice(0, 89).trimEnd()}…`;
    (lineOwn ? ownNotes : genericNotes).push(clean);
  }
  // Own-platform bullets first, so generic lines cannot cap them out.
  const out: string[] = [];
  for (let note of [...ownNotes, ...genericNotes]) {
    const used = out.join(' ').length + (out.length ? 1 : 0);
    if (used + note.length > NOTES_LIMIT) {
      const room = NOTES_LIMIT - used;
      if (room < 24) break;
      note = `${note.slice(0, room - 1).trimEnd()}…`;
    }
    out.push(note);
    if (out.length >= 3) break;
  }
  return out;
}

export function truncateNotes(notes: string | null | undefined, platform?: string | null): string {
  return briefNotes(notes, platform).join('\n');
}

export function formatReleaseDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, {dateStyle: 'medium'});
}

/** One automatic check. Every failure — offline, rate limit, malformed
 *  answer, a version already shown this session — is silent: null. */
export async function runUpdateCheck(
  check: () => Promise<UpdateCheckResult | null>,
  prefs: UpdatePrefs,
  now: number,
  shown: ReadonlySet<string>,
): Promise<UpdateCheckResult | null> {
  try {
    const result = await check();
    if (!result || shown.has(result.offer.latest)) return null;
    return shouldShowUpdate(result.offer, prefs, now) ? result : null;
  } catch { return null; }
}

// ---- Android release pick (desktop picks in Rust, same contract) ----

export type AndroidUpdate = {offer: UpdateOffer; assetUrl: string; pageUrl: string; sizeBytes: number; digest: string; fileName: string};

const strictTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-([0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*))?$/;

/** The installed build identity: the full shipped name (`0.1.67` or
 *  `0.1.67-christmas-preview.2`) stamped at release build time and persisted
 *  on the device, so a preview install is offered the plain release of its
 *  base and a plain install is never loop-nagged with its own base. Stamp
 *  beats persisted; either counts only as a contract identity of exactly
 *  this base version. Null = unknown (a pre-stamp install). */
export function resolveBuildIdentity(
  stamp: string | null | undefined,
  persisted: string | null | undefined,
  base: string,
): string | null {
  for (const candidate of [stamp, persisted]) {
    if (!candidate) continue;
    const match = strictTag.exec(`v${candidate.trim()}`);
    if (!match) continue;
    if (`${match[1]}.${match[2]}.${match[3]}` !== base) continue;
    if (match[5] && !match[5].split(/[.-]/).includes('preview')) continue;
    return candidate.trim();
  }
  return null;
}

/** The newest contract release carrying the exact Android APK, or null.
 *  AnF publishes plain vX.Y.Z prereleases, so this reads the releases list:
 *  GitHub's /releases/latest excludes prereleases and would never fire.
 *  A preview tag (v0.1.67-christmas-preview.2: one suffix identifier is
 *  exactly "preview") is offered, labelled with its full name, to installs
 *  older than it in full identity order — so a preview install (identity
 *  `0.1.67-christmas-preview.2`) is offered plain `0.1.67` and a later
 *  preview, a plain install is never offered its own base again, and the
 *  plain release still pops after a skipped preview. An unknown-identity
 *  install (pre-stamp; `current` is the plain base it reports) may pass
 *  `sameBasePlainOnce` to be offered the plain release of its base once —
 *  the caller persists the marker; a same-base preview is never offered to
 *  it, as that could be a downgrade.
 *  Anything off contract (draft, prefixed or non-preview-suffixed tag,
 *  debug/unsigned APK, missing digest, an address that is not this
 *  project's own) is not offered. */
export function pickAndroidRelease(
  releases: unknown,
  current: string,
  options: {sameBasePlainOnce?: boolean} = {},
): AndroidUpdate | null {
  if (!Array.isArray(releases)) return null;
  let best: AndroidUpdate | null = null;
  for (const release of releases as Record<string, unknown>[]) {
    if (!release || release.draft !== false || typeof release.tag_name !== 'string') continue;
    const match = strictTag.exec(release.tag_name);
    if (!match) continue;
    const suffix = match[5];
    if (suffix && !suffix.split(/[.-]/).includes('preview')) continue;
    const base = `${match[1]}.${match[2]}.${match[3]}`;
    const version = suffix ? `${base}-${suffix}` : base;
    const pageUrl = `https://github.com/mwalikokelvo/AnF/releases/tag/v${version}`;
    if (release.html_url !== pageUrl) continue;
    const order = compareVersions(version, current) ?? 0;
    const sameBasePlainOnce = options.sameBasePlainOnce === true
      && !suffix && version === current;
    if (order <= 0 && !sameBasePlainOnce) continue;
    if (best && (compareVersions(version, best.offer.latest) ?? 0) <= 0) continue;
    const name = `AnF-Android-${base}.apk`;
    const assetUrl = `https://github.com/mwalikokelvo/AnF/releases/download/v${version}/${name}`;
    const assets = Array.isArray(release.assets) ? release.assets as Record<string, unknown>[] : [];
    const asset = assets.find(a => a?.name === name);
    if (!asset || asset.state !== 'uploaded' || asset.browser_download_url !== assetUrl) continue;
    if (typeof asset.size !== 'number' || asset.size <= 0) continue;
    if (typeof asset.digest !== 'string' || !/^sha256:[0-9a-f]{64}$/.test(asset.digest)) continue;
    best = {
      assetUrl, pageUrl, sizeBytes: asset.size, digest: asset.digest.slice('sha256:'.length), fileName: name,
      offer: {
        current, latest: version, newer: true, platform: 'Android', sizeLabel: formatSize(asset.size),
        downloadable: true, fileName: name, digest: asset.digest.slice('sha256:'.length),
        detail: 'Android only allows the update if it is signed with the same key as the installed app. The file is checked against the release SHA-256 before install is offered.',
        publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
        notes: typeof release.body === 'string' ? release.body : null,
      },
    };
  }
  return best;
}

/** Honest manual-check answer when no Android update can be offered:
 *  newer-but-no-verified-file, ahead, current, or nothing published —
 *  never a false "latest published version". Null only for a malformed
 *  answer, which the caller must surface as a failed check. */
export function androidReleaseNotice(releases: unknown, current: string): string | null {
  if (!Array.isArray(releases)) return null;
  let latest: string | null = null;
  for (const release of releases as Record<string, unknown>[]) {
    if (!release || release.draft !== false || typeof release.tag_name !== 'string') continue;
    const match = strictTag.exec(release.tag_name);
    if (!match) continue;
    if (match[5] && !match[5].split(/[.-]/).includes('preview')) continue;
    const version = match[5] ? `${match[1]}.${match[2]}.${match[3]}-${match[5]}` : `${match[1]}.${match[2]}.${match[3]}`;
    if (release.html_url !== `https://github.com/mwalikokelvo/AnF/releases/tag/v${version}`) continue;
    if (!latest || (compareVersions(version, latest) ?? 0) > 0) latest = version;
  }
  if (!latest) return `You have ${current}. No release has been published yet.`;
  const order = compareVersions(latest, current) ?? 0;
  if (order > 0) return `Version ${latest} is available. You have ${current}. No verified file for this Android device yet, so there is nothing to download here — check again later. Nothing was downloaded.`;
  if (order < 0) return `You have ${current}; the latest published release is ${latest}. You are ahead of it, so there is nothing to download.`;
  return `You have ${current}, the latest published version.`;
}

/** Newest contract release newer than current, asset or not. */
export function newerAndroidRelease(releases: unknown, current: string):
    {latest: string; notes: string | null; publishedAt: string | null} | null {
  if (!Array.isArray(releases)) return null;
  let best: {latest: string; notes: string | null; publishedAt: string | null} | null = null;
  for (const release of releases as Record<string, unknown>[]) {
    if (!release || release.draft !== false || typeof release.tag_name !== 'string') continue;
    const match = strictTag.exec(release.tag_name);
    if (!match || (match[5] && !match[5].split(/[.-]/).includes('preview'))) continue;
    const version = match[5] ? `${match[1]}.${match[2]}.${match[3]}-${match[5]}` : `${match[1]}.${match[2]}.${match[3]}`;
    if (release.html_url !== `https://github.com/mwalikokelvo/AnF/releases/tag/v${version}`) continue;
    if ((compareVersions(version, current) ?? 0) <= 0) continue;
    if (best && (compareVersions(version, best.latest) ?? 0) <= 0) continue;
    best = {latest: version, notes: typeof release.body === 'string' ? release.body : null,
      publishedAt: typeof release.published_at === 'string' ? release.published_at : null};
  }
  return best;
}

// ---- The popup itself ----

/** One update download at a time across popup and Settings panel: a
 *  second tap must not start a hidden duplicate of the same file. */
let downloadInFlight = false;
export function updateDownloadInFlight(): boolean { return downloadInFlight; }
/** Claim the single download slot (Settings panel); false = already busy. */
export function claimUpdateDownload(): boolean {
  if (downloadInFlight) return false;
  downloadInFlight = true; return true;
}
export function releaseUpdateDownload(): void { downloadInFlight = false; }

export function showUpdatePopup(
  root: HTMLElement,
  result: UpdateCheckResult,
  options: {storage?: PrefsStorage | null; now?: () => number} = {},
): () => void {
  const {offer} = result;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? Date.now;
  const date = formatReleaseDate(offer.publishedAt);
  const meta = [`You have ${offer.current}`, date && `Released ${date}`, offer.sizeLabel && `Download ${offer.sizeLabel}`]
    .filter(Boolean).join(' · ');
  const notes = briefNotes(offer.notes, offer.platform);
  const status = h('p', {class: 'update-popup-status', role: 'status',
    text: offer.downloadable === false ? (offer.notice ?? '') : ''});
  const guidance = h('p', {class: 'update-popup-guidance', hidden: true});
  const update = h('button', {type: 'button', class: 'primary', 'data-keep-enabled': true,
    text: offer.actionLabel ?? 'Download now'}) as HTMLButtonElement;
  const later = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Remind me later'}) as HTMLButtonElement;
  const bar = h('progress', {'aria-label': 'Update download progress', max: 100, value: 0, hidden: true,
    style: 'width:100%;height:10px;margin:6px 0'}) as HTMLProgressElement;
  const pause = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Pause', hidden: true}) as HTMLButtonElement;
  const cancel = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Cancel download', hidden: true}) as HTMLButtonElement;
  let cancelling = false;
  pause.addEventListener('click', () => {
    pause.disabled = true; pause.textContent = 'Pausing…';
    status.textContent = 'Pausing… what arrived is kept for Resume.';
    void result.pause?.();
  });
  cancel.addEventListener('click', () => {
    cancelling = true; cancel.disabled = true; pause.disabled = true;
    status.textContent = 'Cancelling… what arrived is kept; Resume from Check for updates.';
    void (result.cancel ?? result.pause)?.();
  });
  const skip = h('button', {type: 'button', 'data-keep-enabled': true, text: offer.downloadable === false ? 'Skip for now' : 'Skip version'}) as HTMLButtonElement;
  if (offer.latest === offer.current) skip.hidden = true;
  let busy = false, finished = false;
  const previouslyFocused = document.activeElement as HTMLElement | null;
  const close = () => {
    backdrop.remove(); document.removeEventListener('keydown', onKey);
    if (previouslyFocused?.isConnected) previouslyFocused.focus?.();
  };
  const snooze = () => {
    savePrefs({...loadPrefs(storage), snoozedVersion: offer.latest, snoozeUntil: now() + UPDATE_SNOOZE_MS}, storage);
    close();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !busy) (finished ? close : snooze)();
    if (event.key !== 'Tab') return;
    const focusable = [...backdrop.querySelectorAll<HTMLElement>(
      'button:not([disabled]), summary, [tabindex]')]
      .filter(el => !el.hidden && el.getClientRects().length > 0); // rects, not offsetParent: fixed popup
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    // Trap even when focus escaped the dialog (backdrop click, a button
    // hidden mid-download): Tab comes back inside, never behind it.
    if (!focusable.includes(document.activeElement as HTMLElement)) {
      event.preventDefault(); (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  later.addEventListener('click', () => (finished ? close : snooze)());
  skip.addEventListener('click', () => {
    if (offer.downloadable === false)
      savePrefs({...loadPrefs(storage), snoozedVersion: offer.latest,
        snoozeUntil: now() + 7 * UPDATE_SNOOZE_MS}, storage);
    else savePrefs({...loadPrefs(storage), skipped: offer.latest}, storage);
    close();
  });
  const runStep = async (step: (onProgress?: (p: UpdateProgress) => void) => Promise<UpdateStep>,
      progress: string, kind: 'download' | 'install' = 'download', retryLabel?: string) => {
    if (busy) return;
    if (kind === 'download' && downloadInFlight) {
      status.textContent = 'This update is already downloading in AnF — see its progress there. Nothing was started twice.';
      return;
    }
    busy = true;
    if (kind === 'download') downloadInFlight = true;
    update.disabled = later.disabled = skip.disabled = true;
    pause.hidden = kind !== 'download' || !result.pause;
    cancel.hidden = kind !== 'download' || !(result.cancel || result.pause);
    pause.disabled = cancel.disabled = false;
    pause.textContent = 'Pause';
    // Progress panel yields at once, indeterminate until bytes are known.
    if (kind === 'download') { bar.hidden = false; bar.removeAttribute('value'); if (result.pause) pause.focus(); }
    status.textContent = progress;
    try {
      const done = await step(p => {
        if (p.total > 0) { bar.hidden = false; bar.value = Math.min(100, Math.floor(p.done / p.total * 100)); }
        const pct = p.total > 0 ? Math.floor(p.done / p.total * 100) : 0;
        status.textContent = p.phase === 'verifying'
          ? 'Download complete. Checking it before install…'
          : `Downloading in AnF… ${pct}% (${formatSize(p.done)} of ${formatSize(p.total)}). Pause keeps what arrived.`;
      });
      status.textContent = done.message;
      guidance.textContent = done.guidance ?? '';
      guidance.hidden = !done.guidance;
      if (done.next) {
        const next = done.next;
        update.textContent = next.label;
        update.onclick = () => void runStep(
          async () => ({message: await next.run(), guidance: done.guidance}), 'Opening…', 'install', next.label);
        update.disabled = false;
      } else {
        finished = true;
        update.hidden = true;
        skip.hidden = true;
        later.textContent = 'Close';
      }
    } catch (error) {
      // Plain words, installer never offered: a checksum mismatch lands here.
      // Paused/interrupted keeps the partial, so the same button resumes it;
      // a failed install tap retries the install, never re-downloads.
      status.textContent = String(error).replace(/^Error:\s*/, '');
      if (kind === 'install') update.textContent = retryLabel ?? 'Try install again';
      else if (result.pause) update.textContent = offer.sizeLabel ? `Resume update (${offer.sizeLabel})` : 'Resume update';
      update.disabled = false;
      if (cancelling) close();
    } finally {
      busy = false;
      if (kind === 'download') downloadInFlight = false;
      cancelling = false;
      pause.hidden = true;
      cancel.hidden = true;
      later.disabled = skip.disabled = false;
      // Pause/Cancel held focus and just hid: land on the next real
      // action (Resume / install / Close), never on the page behind.
      if (backdrop.isConnected)
        (finished ? later : update.disabled || update.hidden ? later : update).focus();
    }
  };
  update.onclick = () => void runStep(result.update, offer.progressLabel ?? 'Working…');
  const whatsNew = notes.length
    ? h('div', {class: 'update-popup-whatsnew'},
        h('strong', {text: "What's new"}),
        // Release notes are untrusted text: brief plain bullets, text only.
        h('ul', {}, ...notes.map(note => h('li', {text: note}))))
    : null;
  if (offer.downloadable === false) update.disabled = true;
  // Decluttered, not deleted: filename, checksum, publisher/previous/full
  // notes stay reachable folded, labelled, text only.
  const detailLines = [
    offer.fileName && `File: ${offer.fileName}${offer.sizeLabel ? ` (${offer.sizeLabel})` : ''}`,
    offer.digest && `SHA-256: ${offer.digest}`,
    offer.detail,
    offer.previousVersion && `Previous release: ${offer.previousVersion}. Your previous installer stays on disk; whether downgrading keeps data is untested.`,
  ].filter(Boolean) as string[];
  const fullNotes = (offer.notes || '').trim().slice(0, 1200);
  const details = detailLines.length || fullNotes
    ? h('details', {class: 'update-popup-details'}, h('summary', {text: 'Details'}),
        ...detailLines.map(line => h('p', {text: line})),
        fullNotes ? h('p', {text: 'Full release notes (all platforms):'}) : null,
        fullNotes ? h('pre', {class: 'update-popup-fullnotes', text: fullNotes}) : null)
    : null;
  const backdrop = h('div', {class: 'update-popup-backdrop'},
    h('section', {class: 'update-popup', role: 'dialog', 'aria-modal': 'true', 'aria-label': `AnF ${offer.latest} is available`},
      h('div', {class: 'update-popup-head'},
        h('span', {class: 'update-popup-badge', text: 'Update available'}),
        h('h2', {text: `AnF ${offer.latest}`})),
      h('p', {class: 'update-popup-meta', text: meta}),
      whatsNew,
      offer.downloadable === false ? null : h('p', {class: 'update-popup-installover',
        text: 'Installs over your current AnF — do not uninstall first, or your data goes with it.'}),
      status, bar, guidance, details,
      h('div', {class: 'update-popup-actions'}, update, pause, cancel, later, skip),
    ));
  document.addEventListener('keydown', onKey);
  root.append(backdrop);
  later.focus(); // safe default, never Download on open
  return close;
}

/** Whether a close check is due: not a repeat of a check moments ago. */
export function shouldCloseCheck(lastCheckAt: number, now: number): boolean {
  return now - lastCheckAt >= UPDATE_CLOSE_CHECK_MIN_MS;
}

/** A manual check from a physical click: it always answers, and it shows
 *  the popup even for a version the automatic check was told to skip or
 *  snooze — the person just asked. Returns what happened, in plain terms. */
export async function runManualUpdateCheck(
  root: HTMLElement,
  check: () => Promise<UpdateCheckResult | null>,
  options: {storage?: PrefsStorage | null; now?: () => number;
    onNotice?: (message: string) => void} = {},
): Promise<'shown' | 'none' | 'failed' | 'notice'> {
  let result: UpdateCheckResult | null;
  try { result = await check(); } catch { return 'failed'; }
  if (!result) return 'none';
  // No offer to pop (up to date / ahead / no verified file for this
  // device): answer in words, honestly, where the person tapped.
  if (result.offer.newer === false && result.offer.notice) {
    options.onNotice?.(result.offer.notice);
    return 'notice';
  }
  if (!root.querySelector('.update-popup')) showUpdatePopup(root, result, options);
  return 'shown';
}

/** Check on launch, on close, then every 6 hours. "Close" is the window
 *  being hidden (desktop close hides to the tray; Android backgrounds the
 *  app) or the page being unloaded: the check runs then, and a popup it
 *  finds is waiting when the app is next opened. Once per version per
 *  session; the remind/skip choices persist across launches. A failed
 *  check is silent and never blocks use or closing. */
export function startUpdatePopup(
  root: HTMLElement,
  check: () => Promise<UpdateCheckResult | null>,
  options: {intervalMs?: number; storage?: PrefsStorage | null; now?: () => number} = {},
): () => void {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? Date.now;
  const shown = new Set<string>();
  let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
  let lastCheckAt = Number.NEGATIVE_INFINITY;
  const tick = async () => {
    if (stopped) return;
    lastCheckAt = now();
    const result = await runUpdateCheck(check, loadPrefs(storage), now(), shown);
    if (result && !stopped && !root.querySelector('.update-popup')) {
      shown.add(result.offer.latest);
      showUpdatePopup(root, result, {storage, now});
    }
    if (!stopped) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void tick(), options.intervalMs ?? UPDATE_CHECK_INTERVAL_MS);
    }
  };
  const onCloseCheck = () => {
    if (!stopped && shouldCloseCheck(lastCheckAt, now())) void tick();
  };
  const onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') onCloseCheck();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onCloseCheck);
  void tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', onCloseCheck);
  };
}
