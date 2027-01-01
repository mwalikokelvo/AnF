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
  /** False when no verified file exists for this machine yet:
   *  the popup then offers only Later/Skip, no fake primary. */
  downloadable?: boolean;
  /** Shown in the popup when no download is offered yet. */
  note?: string;
  fileName?: string | null;
  digest?: string | null;
  previousVersion?: string | null;
  progressLabel?: string;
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
  if (offer.newer !== true) {
    const newer = compareVersions(offer.latest, offer.current);
    if (newer === null || newer <= 0) return false;
  }
  if (prefs.skipped && (compareVersions(offer.latest, prefs.skipped) ?? 1) <= 0) return false;
  if (prefs.snoozedVersion && prefs.snoozeUntil && now < prefs.snoozeUntil
      && (compareVersions(offer.latest, prefs.snoozedVersion) ?? 1) <= 0) return false;
  return true;
}

const PLATFORMS = ['android', 'windows', 'linux', 'macos', 'mac', 'ios'];
const normPlatform = (p: string): string => p === 'mac' ? 'macos' : p;
const platformsIn = (text: string): Set<string> => new Set(PLATFORMS
  .filter(p => new RegExp(`\\b${p}\\b`).test(text)).map(normPlatform));
const NOTE_NOISE = /\bsha-?256(sums)?\b|\bchecksums?\b|do not uninstall|smartscreen|full changelog|\.(apk|exe|dmg|appimage|tar\.gz|zip|msi)\b|^(download|install|uninstall|verify|extract)\b[^.]*\b(file|installer)\b|^(run|open)\b[^.]*\b(installer|file)\b|^[0-9a-f]{64}$/i;
const SKIP_HEAD = /\b(downloads?|installs?|installation|checksums?|sha-?256(sums)?|sha|verify|assets|licen[cs]e)\b/;

export function briefNotes(notes: string | null | undefined, platform?: string | null): string[] {
  const raw = notes;
  if (typeof raw !== 'string') return [];
  const own = normPlatform((platform || '').toLowerCase());
  const ownNotes: string[] = [], genericNotes: string[] = [];
  // Section state with heading level: a deeper generic subheading
  // keeps its parent section; a skipped (download) section stays
  // skipped through subheadings until a same/shallower heading.
  let section: Set<string> | 'skip' | null = null, sectionLevel = 0; // null generic, 'skip', Set
  let fenced = false;
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line || line.startsWith('|')) continue;
    if (/^([-*_])(\s*\1){2,}$/.test(line)) continue; // rule
    const bare = line.replace(/^(?:>\s?)+/, '');
    let heading = null, level = 2;
    const atx = /^(#{1,6})\s*(.+?)\s*#*$/.exec(bare);
    const bold = /^(?:\*\*|__)(.+?)(?:\*\*|__):?$/.exec(bare);
    const label = /^([A-Za-z][^:]{1,40}):$/.exec(bare);
    const bareLabel = PLATFORMS.includes(bare.toLowerCase())
      || /^(downloads?|installs?|checksums?|sha256sums|licen[cs]e|assets|what'?s new|changes|fixes)$/i.test(bare)
    || (!/^([-*+]|\d+[.)])\s/.test(bare) && bare.split(' ').length <= 5 && !/[.!]$/.test(bare)
        && bare.toLowerCase().split(' ').every(w =>
            /^(downloads?|installs?|installation|checksums?|sha-?256(sums)?|licen[cs]e|assets|windows|android|linux|macos|mac|ios|instructions?|verification|notes?|only|for|changes|fixes|what'?s|new|updates?|guide|steps?|and)$/.test(w))
        && (SKIP_HEAD.test(bare.toLowerCase())
            || platformsIn(bare.toLowerCase()).size > 0))
      ? bare : null;
    if (atx && /[A-Za-z]/.test(atx[2])) { heading = atx[2]; level = atx[1].length; }
    else if (i + 1 < lines.length && /^\s*(=+|-+)\s*$/.test(lines[i + 1])
        && !/^(?:[-*+]|\d+[.)])\s/.test(bare)) {
      heading = bare; level = lines[i + 1].trim().startsWith('=') ? 1 : 2; i++;
    }
    else if (bold && bold[1].length <= 60) heading = bold[1];
    else if (label && label[1].split(/\s+/).length <= 5) heading = label[1];
    else if (bareLabel) heading = bareLabel;
    if (heading !== null) {
      const head = heading.toLowerCase();
      const named = platformsIn(head);
      if (section === 'skip' && level > sectionLevel) continue;
      if (SKIP_HEAD.test(head) && !/\b(improvements?|fixes|changes)\b/.test(head)) {
        section = 'skip'; sectionLevel = level;
      } else if (named.size) { section = named; sectionLevel = level; }
      else if (level <= sectionLevel || section === null) {
        section = null; sectionLevel = level;
      } // deeper generic subheading keeps the parent section
      continue;
    }
    if (section === 'skip') continue;
    const inOwnSection = section instanceof Set && !!own && section.has(own);
    if (section instanceof Set && !inOwnSection) continue;
    let clean = line
      .replace(/<!--.*?-->/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/https?:\/\/\S+/g, '').replace(/\bwww\.\S+/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/^>\s?/, '')
      .replace(/^(?:[-*•]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s+/, '')
      .replace(/(\*\*|__|~~|`)/g, '')
      .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$|[.,;:])/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean || NOTE_NOISE.test(clean) || /^\[[^\]]+\]:/.test(clean)) continue;
    const labelled = /^(?:for )?([a-z]+)(?: only)?:\s+(.+)$/i.exec(clean);
    let lineOwn = inOwnSection;
    if (labelled && PLATFORMS.includes(labelled[1].toLowerCase())) {
      if (normPlatform(labelled[1].toLowerCase()) !== own) continue;
      clean = labelled[2].trim();
      lineOwn = true;
    } else {
      const named = platformsIn(clean.toLowerCase());
      if (named.size && !named.has(own)) continue;
      if (named.has(own)) lineOwn = true;
    }
    if (clean.length > 90) clean = `${clean.slice(0, 89).trimEnd()}…`;
    const bucket = lineOwn ? ownNotes : genericNotes;
    if (!bucket.includes(clean)) bucket.push(clean);
  }
  const out: string[] = [];
  for (const note of [...ownNotes, ...genericNotes]) {
    if (out.length >= 3) break;
    if (out.join(' ').length + note.length > 240) continue; // short later fits
    if (!out.includes(note)) out.push(note);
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

export type AndroidUpdate = {offer: UpdateOffer; assetUrl: string; pageUrl: string; sizeBytes: number; digest: string};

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
      assetUrl, pageUrl, sizeBytes: asset.size, digest: asset.digest.slice('sha256:'.length),
      offer: {
        current, latest: version, newer: true, platform: 'Android', sizeLabel: formatSize(asset.size),
        publishedAt: typeof release.published_at === 'string' ? release.published_at : null,
        notes: typeof release.body === 'string' ? release.body : null,
      },
    };
  }
  return best;
}


/** Newest contract release newer than current, asset or not — so a
 *  manual check can honestly say "newer, but no verified Android file
 *  yet" instead of claiming the installed version is the latest. */
export function newerAndroidRelease(
  releases: unknown,
  current: string,
): {latest: string; notes: string | null; publishedAt: string | null} | null {
  if (!Array.isArray(releases)) return null;
  let best: {latest: string; notes: string | null; publishedAt: string | null} | null = null;
  for (const release of releases as Record<string, unknown>[]) {
    if (!release || release.draft !== false || typeof release.tag_name !== 'string') continue;
    const match = strictTag.exec(release.tag_name);
    if (!match) continue;
    const suffix = match[5];
    if (suffix && !suffix.split(/[.-]/).includes('preview')) continue;
    const version = suffix ? `${match[1]}.${match[2]}.${match[3]}-${suffix}`
      : `${match[1]}.${match[2]}.${match[3]}`;
    if (release.html_url !== `https://github.com/mwalikokelvo/AnF/releases/tag/v${version}`) continue;
    if ((compareVersions(version, current) ?? 0) <= 0) continue;
    if (best && (compareVersions(version, best.latest) ?? 0) <= 0) continue;
    best = {latest: version,
      notes: typeof release.body === 'string' ? release.body : null,
      publishedAt: typeof release.published_at === 'string' ? release.published_at : null};
  }
  return best;
}

// ---- The popup itself ----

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
  const status = h('p', {class: 'update-popup-status', role: 'status', text: offer.note ?? ''});
  const guidance = h('p', {class: 'update-popup-guidance', hidden: true});
  const update = h('button', {type: 'button', class: 'primary', 'data-keep-enabled': true,
    text: offer.actionLabel ?? 'Download now'}) as HTMLButtonElement;
  const later = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Remind me later'}) as HTMLButtonElement;
  const bar = h('progress', {'aria-label': 'Update download progress', max: 100, value: 0, hidden: true,
    style: 'width:100%;height:10px;margin:6px 0'}) as HTMLProgressElement;
  const pause = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Pause', hidden: true}) as HTMLButtonElement;
  pause.addEventListener('click', () => { void result.pause?.(); });
  const cancel = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Cancel download', hidden: true}) as HTMLButtonElement;
  cancel.addEventListener('click', () => {
    void (result.cancel ?? result.pause)?.();
    status.textContent = 'Download cancelled. The partial file is kept; Resume continues it.';
    cancel.hidden = true;
  });
  const skip = h('button', {type: 'button', 'data-keep-enabled': true, text: 'Skip version'}) as HTMLButtonElement;
  let busy = false, finished = false;
  const previouslyFocused = document.activeElement as HTMLElement | null;
  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    previouslyFocused?.focus?.();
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
      .filter(el => !el.hidden && el.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  };
  later.addEventListener('click', () => (finished ? close : snooze)());
  skip.addEventListener('click', () => {
    savePrefs({...loadPrefs(storage), skipped: offer.latest}, storage);
    close();
  });
  const runStep = async (step: (onProgress?: (p: UpdateProgress) => void) => Promise<UpdateStep>, progress: string) => {
    busy = true;
    update.disabled = later.disabled = skip.disabled = true;
    if (result.pause) pause.focus();
    pause.hidden = !result.pause;
    cancel.hidden = !(result.cancel || result.pause);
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
          async () => ({message: await next.run(), guidance: done.guidance}), 'Opening…');
        update.disabled = false;
      } else {
        finished = true;
        update.hidden = true;
        skip.hidden = true;
        later.textContent = 'Close';
      }
    } catch (error) {
      // Plain words, installer never offered: a checksum mismatch lands here.
      // Paused/interrupted keeps the partial, so the same button resumes it.
      status.textContent = String(error).replace(/^Error:\s*/, '');
      if (result.pause) update.textContent = offer.sizeLabel ? `Resume update (${offer.sizeLabel})` : 'Resume update';
      update.disabled = false;
    } finally {
      busy = false;
      pause.hidden = cancel.hidden = true;
      later.disabled = skip.disabled = false;
    }
  };
  if (offer.downloadable === false) update.disabled = true;
  update.onclick = () => void runStep(result.update, offer.progressLabel ?? 'Working…');
  const whatsNew = notes.length
    ? h('div', {class: 'update-popup-whatsnew'},
        h('strong', {text: "What's new"}),
        // Release notes are untrusted text: brief plain bullets, text only.
        h('ul', {}, ...notes.map(note => h('li', {text: note}))))
    : null;
  const backdrop = h('div', {class: 'update-popup-backdrop'},
    h('section', {class: 'update-popup', role: 'dialog', 'aria-modal': 'true', 'aria-label': `AnF ${offer.latest} is available`},
      h('div', {class: 'update-popup-head'},
        h('span', {class: 'update-popup-badge', text: 'Update available'}),
        h('h2', {text: `AnF ${offer.latest}`})),
      h('p', {class: 'update-popup-meta', text: meta}),
      whatsNew,
      offer.downloadable === false ? null : h('p', {class: 'update-popup-installover',
        text: 'Installs over your current AnF — do not uninstall first, or your data goes with it.'
          + (offer.platform === 'Android'
            ? ' Android only installs it if signed with the same key as the installed app.' : '')}),
      h('details', {class: 'update-popup-more'},
        h('summary', {text: 'More detail'}),
        offer.fileName ? h('p', {text: `File: ${offer.fileName}`}) : null,
        offer.digest ? h('p', {text: `SHA-256: ${offer.digest}`}) : null,
        offer.previousVersion ? h('p', {text: `Previous version: ${offer.previousVersion}`}) : null,
        h('p', {text: 'The download is checked against the release SHA-256 before install. '
          + 'That proves it is complete and unchanged from the release, not that your system '
          + 'knows the publisher; it may warn the installer is unsigned.'}),
        offer.notes ? h('pre', {class: 'update-popup-fullnotes', text: offer.notes}) : null),
      status, bar, guidance,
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
  options: {storage?: PrefsStorage | null; now?: () => number} = {},
): Promise<'shown' | 'none' | 'failed'> {
  let result: UpdateCheckResult | null;
  try { result = await check(); } catch { return 'failed'; }
  if (!result) return 'none';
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
