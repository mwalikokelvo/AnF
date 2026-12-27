// Browser privacy defaults — pure, deterministic core.
//
// One job, no I/O: turn "is my browser spying on me?" into a checklist the
// user can actually finish. Each item says what the setting sends, what the
// vendor default is, the hardened value, and where to flip it — for Brave
// (toggle-by-toggle) and LibreWolf (mostly already hardened by default).
// Facts checked 2026-12-25 against Brave support/blog and LibreWolf docs;
// see the spine study for sources. This module never reads or writes a real
// browser profile: the user flips toggles, then marks items done here.

export type BrowserId = 'brave' | 'librewolf';
export type DefaultState = 'on-by-default' | 'off-by-default' | 'opt-in' | 'removed-by-default';
/** What the user does with this item. Protective defaults are keep-on,
 *  never counted as "still sending". */
export type ToggleAction = 'switch-off' | 'verify-off' | 'keep-on' | 'choose' | 'guard';

export interface PrivacyToggle {
  id: string;
  browser: BrowserId;
  label: string;
  /** What leaves the device / what the feature does, in plain words. */
  sends: string;
  defaultState: DefaultState;
  /** The hardened value to set. */
  hardened: string;
  /** Exact settings path. */
  where: string;
  /** True when flipping it can break sites or lose a feature. */
  tradeoff: boolean;
  action: ToggleAction;
}

export const PRIVACY_TOGGLES: PrivacyToggle[] = [
  // --- Brave: sends something to Brave by default ---
  { id: 'brave-p3a', browser: 'brave', label: 'Privacy-preserving product analytics (P3A)',
    sends: 'Anonymous bucketed answers about feature use to Brave; designed so answers cannot identify you.',
    defaultState: 'on-by-default', action: 'switch-off', hardened: 'Off',
    where: 'Settings → Privacy and security → Data collection', tradeoff: false },
  { id: 'brave-daily-ping', browser: 'brave', label: 'Daily usage ping',
    sends: 'Once a day on first launch: platform, channel, version, daily/weekly/monthly-active flags, install week/date. No identifiers, per Brave.',
    defaultState: 'on-by-default', action: 'switch-off', hardened: 'Off',
    where: 'Settings → Privacy and security → Data collection', tradeoff: false },
  { id: 'brave-diagnostics', browser: 'brave', label: 'Diagnostic / crash reports',
    sends: 'Crash dumps to Brave when the browser crashes. Pre-ticked on the welcome screen; off if declined there.',
    defaultState: 'on-by-default', action: 'switch-off', hardened: 'Off',
    where: 'Settings → Privacy and security → Data collection', tradeoff: false },
  { id: 'brave-sponsored-ads', browser: 'brave', label: 'Sponsored ads (new-tab images & sponsored sites)',
    sends: 'Downloads a per-country sponsored catalog; shows a sponsored image about every 4th new tab. Brave says interactions are not collected.',
    defaultState: 'on-by-default', action: 'switch-off', hardened: 'Off (Enable Sponsored Ads)',
    where: 'brave://settings/privacy, plus New Tab → Customize → Background Image / Top Sites', tradeoff: false },
  { id: 'brave-cards-news', browser: 'brave', label: 'New-tab cards / Brave News',
    sends: 'Fetches news/feed cards for the new-tab page; sources you pick decide what is requested.',
    defaultState: 'on-by-default', action: 'switch-off', hardened: 'Off (Show Brave News / cards)',
    where: 'New Tab → Customize → Brave News / Cards', tradeoff: false },
  // --- Brave: off / opt-in, verify they stayed off ---
  { id: 'brave-rewards', browser: 'brave', label: 'Brave Rewards / Brave Ads',
    sends: 'Opt-in only. If enabled, ad catalogs and anonymous confirmation logs (brave://rewards-internals) exist; custodial link shares data with that partner.',
    defaultState: 'opt-in', action: 'verify-off', hardened: 'Leave off; if on, all Ads Settings off',
    where: 'Settings → Rewards → Ads Settings', tradeoff: false },
  { id: 'brave-web-discovery', browser: 'brave', label: 'Web Discovery Project',
    sends: 'Opt-in only. If on, contributes anonymous search queries, result clicks, visited URLs and time-on-page to build Brave Search index (STAR protocol).',
    defaultState: 'opt-in', action: 'verify-off', hardened: 'Off',
    where: 'Settings → Search engine → Web Discovery Project', tradeoff: false },
  { id: 'brave-search-suggestions', browser: 'brave', label: 'Search suggestions in address bar',
    sends: 'If on, partial typed text is sent to the search engine before Enter. Prediction service is off by default in Brave.',
    defaultState: 'off-by-default', action: 'verify-off', hardened: 'Off (autocomplete / prediction service)',
    where: 'Settings → Appearance → Show autocomplete suggestions in address bar; Settings → Privacy and security → Prediction services', tradeoff: false },
  { id: 'brave-leo-history', browser: 'brave', label: 'Leo AI history',
    sends: 'Chats are processed on Brave servers (not retained/trained on, per Brave); history itself is stored only on-device until cleared.',
    defaultState: 'opt-in', action: 'verify-off', hardened: 'History off or Clear Leo data; hide Leo if unused',
    where: 'Settings → Leo → Clear Leo data', tradeoff: false },
  { id: 'brave-wallet-web3', browser: 'brave', label: 'Web3 wallet',
    sends: 'Nothing until a wallet is created/used; then chain RPC providers see addresses and requests. Hiding the icon does not disable it — Group Policy does (desktop).',
    defaultState: 'off-by-default', action: 'verify-off', hardened: 'Do not create; hide icon; Group Policy disable if unwanted',
    where: 'Settings → Appearance → Customize toolbar (hide); Group Policy (disable)', tradeoff: false },
  { id: 'brave-location', browser: 'brave', label: 'Location permission',
    sends: 'Sites only get location after a per-site prompt; a granted site receives precise coordinates from the OS.',
    defaultState: 'off-by-default', action: 'choose', hardened: 'Ask / Block; review granted sites',
    where: 'Settings → Privacy and security → Site and Shields settings → Location', tradeoff: true },
  { id: 'brave-translate', browser: 'brave', label: 'Brave Translate',
    sends: 'Page text is sent to Brave self-hosted Lingvanex server when you translate; Brave says no caching and no model training on it.',
    defaultState: 'opt-in', action: 'choose', hardened: 'Use knowingly, or disable offer-to-translate for sensitive pages',
    where: 'Settings → Languages → Offer to translate', tradeoff: true },
  { id: 'brave-shields-aggressive', browser: 'brave', label: 'Shields: trackers & ads blocking',
    sends: 'Blocks third-party ads/trackers and farbles fingerprinting signals. Aggressive also blocks first-party ads (incl. Brave Search ads).',
    defaultState: 'on-by-default', action: 'keep-on', hardened: 'Aggressive; fingerprinting on; HTTPS upgrade Strict',
    where: 'Settings → Shields', tradeoff: true },
  // --- LibreWolf: hardened by default, verify + know the tradeoffs ---
  { id: 'librewolf-telemetry', browser: 'librewolf', label: 'Telemetry / crash reports / studies',
    sends: 'Nothing: telemetry, crash reporting, Normandy/studies and recommendations are disabled/removed; no data-collection infrastructure.',
    defaultState: 'removed-by-default', action: 'verify-off', hardened: 'Already off — nothing to flip',
    where: 'librewolf.net/docs/features (verify only)', tradeoff: false },
  { id: 'librewolf-sponsored', browser: 'librewolf', label: 'Sponsored content & search suggestions',
    sends: 'Nothing: sponsored home content, Mozilla VPN ads, extension recommendations and urlbar search suggestions/ads are removed/disabled.',
    defaultState: 'removed-by-default', action: 'verify-off', hardened: 'Already off — nothing to flip',
    where: 'librewolf.net/docs/features (verify only)', tradeoff: false },
  { id: 'librewolf-tracking', browser: 'librewolf', label: 'Tracking protection + uBlock Origin',
    sends: 'Strict tracking protection plus bundled uBlock Origin with custom lists; cookies/site data deleted on close by default.',
    defaultState: 'on-by-default', action: 'keep-on', hardened: 'Keep Strict; per-site exception only when a login breaks',
    where: 'Settings → Privacy & Security', tradeoff: true },
  { id: 'librewolf-safe-browsing', browser: 'librewolf', label: 'Google Safe Browsing',
    sends: 'Disabled (not removed) by default (privacy/censorship concern), so no partial URL hashes go to Google — and no phishing-list warning either.',
    defaultState: 'removed-by-default', action: 'choose', hardened: 'Know the tradeoff; re-enable only deliberately',
    where: 'about:config (deliberate opt-in only)', tradeoff: true },
  { id: 'librewolf-sync-search', browser: 'librewolf', label: 'Sync & default search',
    sends: 'Firefox Sync disabled unless explicitly enabled; privacy-respecting engines (DuckDuckGo/Searx) included instead of Google.',
    defaultState: 'off-by-default', action: 'verify-off', hardened: 'Leave Sync off unless needed',
    where: 'Settings → Sync / Search', tradeoff: false },
  // --- Session safety first: never lose open work to a restart ---
  { id: 'brave-session-restore', browser: 'brave', label: 'Session restore — verify BEFORE any restart',
    sends: 'Nothing. This guards your open tabs: do not restart Brave for updates or settings until restore is verified, or a session can be lost.',
    defaultState: 'off-by-default', hardened: 'Verify Continue where you left off is ON, count open tabs, bookmark them all (Ctrl+Shift+D) as backup — restore can fail even when enabled; only then restart',
    where: 'Settings → Get started → On startup', tradeoff: true, action: 'guard' },
  { id: 'librewolf-session-restore', browser: 'librewolf', label: 'Session restore vs clear-on-close',
    sends: 'Nothing. Clearing history on exit stops session restore working; cookies/site data clear on close by default, signing you out.',
    defaultState: 'on-by-default', hardened: 'Decide deliberately: restore previous session, plus cookie exceptions for sites you stay signed in to',
    where: 'Settings → General → Startup; Settings → Privacy & Security → Cookies and Site Data', tradeoff: true, action: 'guard' },
  // --- Brave adjacent set ---
  { id: 'brave-webrtc', browser: 'brave', label: 'WebRTC IP handling',
    sends: 'Video-call tech can reveal local/public IP addresses to sites, even behind a VPN, under the default policy.',
    defaultState: 'on-by-default', hardened: 'Disable non-proxied UDP (strictest; may break some calls) or Default public interface only',
    where: 'Settings → Privacy and security → WebRTC IP handling policy', tradeoff: true, action: 'choose' },
  { id: 'brave-secure-dns', browser: 'brave', label: 'Secure DNS (DNS over HTTPS)',
    sends: 'Plain DNS lets the network/ISP see which domains you look up, even when page content is encrypted.',
    defaultState: 'off-by-default', hardened: 'On, with a resolver you choose deliberately',
    where: 'Settings → Privacy and security → Security → Use secure DNS', tradeoff: true, action: 'choose' },
  { id: 'brave-clear-on-exit', browser: 'brave', label: 'Clear browsing data on exit / Forgetful Browsing',
    sends: 'History, cookies and cache persist between sessions by default, so sites can recognise return visits.',
    defaultState: 'off-by-default', hardened: 'Clear history/cache on exit; Forget me when I close this site per site or globally',
    where: 'Settings → Privacy and security → Clear browsing data → On exit; Shields icon → Forget me', tradeoff: true, action: 'choose' },
  { id: 'brave-sync', browser: 'brave', label: 'Brave Sync chain',
    sends: 'Opt-in. If a sync chain exists, bookmarks/history/passwords (chosen types) sync end-to-end encrypted via Brave servers.',
    defaultState: 'opt-in', hardened: 'Leave off, or review synced types and chain devices',
    where: 'Settings → Sync', tradeoff: false, action: 'verify-off' },
  { id: 'brave-extensions', browser: 'brave', label: 'Extensions and their permissions',
    sends: 'Each extension can read/change data on sites it has permission for; a bad or sold extension sees what you see.',
    defaultState: 'off-by-default', hardened: 'Remove unused; site access On click where possible',
    where: 'brave://extensions → Details → Site access', tradeoff: true, action: 'choose' },
  { id: 'brave-site-permissions', browser: 'brave', label: 'Camera, microphone, notifications, unused-site permissions',
    sends: 'Granted sites keep access until revoked; notification grants let sites push to you anytime.',
    defaultState: 'off-by-default', hardened: 'Ask/block by default; automatically remove permissions from unused sites; review grants',
    where: 'Settings → Privacy and security → Site and Shields settings', tradeoff: true, action: 'choose' },
  { id: 'brave-passwords-autofill', browser: 'brave', label: 'Password manager and autofill',
    sends: 'Saved passwords/autofill stay on-device unless Sync includes them; anyone with the unlocked profile can use them.',
    defaultState: 'on-by-default', hardened: 'Offer-to-save off if you use a separate manager; never save on shared profiles',
    where: 'Settings → Autofill and passwords', tradeoff: true, action: 'choose' },
  { id: 'brave-background-apps', browser: 'brave', label: 'Continue running background apps when closed',
    sends: 'Brave processes can keep running after windows close, holding sessions and network activity alive.',
    defaultState: 'on-by-default', hardened: 'Off',
    where: 'Settings → System → Continue running background apps when Brave is closed', tradeoff: false, action: 'choose' },
  { id: 'brave-search-engine', browser: 'brave', label: 'Default search engine',
    sends: 'Every address-bar search goes to the chosen engine with your query and IP; engines differ in logging and profiling.',
    defaultState: 'on-by-default', hardened: 'Choose deliberately (Brave Search / DuckDuckGo / Startpage class), private windows too',
    where: 'Settings → Search engine', tradeoff: false, action: 'choose' },
  { id: 'brave-tor-ipfs', browser: 'brave', label: 'Private window with Tor / IPFS',
    sends: 'Tor windows route via Tor relays (smaller crowd than Tor Browser, so less anonymity); IPFS resolution can fetch from peers.',
    defaultState: 'off-by-default', hardened: 'Know the limit; disable IPFS resolution if unused',
    where: 'Settings → Extensions / IPFS', tradeoff: true, action: 'choose' },
  // --- LibreWolf adjacent set ---
  { id: 'librewolf-rfp', browser: 'librewolf', label: 'Resist Fingerprinting (RFP), canvas and WebGL',
    sends: 'RFP standardises timezone/language/theme and gates canvas/WebGL behind per-site prompts, so sites cannot easily single you out.',
    defaultState: 'on-by-default', hardened: 'Keep on; allow canvas/WebGL per site only when a site breaks',
    where: 'Settings → Privacy & Security; per-site permission prompts', tradeoff: true, action: 'keep-on' },
  { id: 'librewolf-letterboxing', browser: 'librewolf', label: 'Letterboxing (window-size rounding)',
    sends: 'Exact window size is a fingerprint signal; letterboxing rounds the page area in fixed steps with margins.',
    defaultState: 'off-by-default', hardened: 'Optional override recipe if you want it; not a default',
    where: 'librewolf.overrides.cfg (deliberate opt-in)', tradeoff: true, action: 'choose' },
  { id: 'librewolf-https-only', browser: 'librewolf', label: 'HTTPS-Only mode',
    sends: 'Plain HTTP exposes page content and the exact URL to the network; HTTPS-Only upgrades or warns first.',
    defaultState: 'on-by-default', hardened: 'Keep on; per-site exception only deliberately',
    where: 'Settings → Privacy & Security → HTTPS-Only Mode', tradeoff: true, action: 'keep-on' },
  { id: 'librewolf-doh', browser: 'librewolf', label: 'DNS over HTTPS choice',
    sends: 'DoH is off by default because picking a DNS provider is a trust trade-off; plain DNS is visible to the network.',
    defaultState: 'off-by-default', hardened: 'Choose a resolver deliberately, or keep system DNS knowingly',
    where: 'Settings → Privacy & Security → DNS over HTTPS', tradeoff: true, action: 'choose' },
  { id: 'librewolf-drm', browser: 'librewolf', label: 'DRM playback (Widevine)',
    sends: 'DRM modules expose client identifiers to streaming services; LibreWolf leaves DRM off by default.',
    defaultState: 'off-by-default', hardened: 'Leave off; enable per service only if you stream there',
    where: 'Settings → General → Digital Rights Management (DRM) Content', tradeoff: true, action: 'verify-off' },
  { id: 'librewolf-updates', browser: 'librewolf', label: 'Updates come from your package manager',
    sends: 'Nothing. But an out-of-date browser is the biggest real-world risk; LibreWolf relies on your install route for updates.',
    defaultState: 'off-by-default', hardened: 'Confirm your package manager / download route actually updates it; check version monthly',
    where: 'Settings → General → LibreWolf Updates / your package manager', tradeoff: false, action: 'guard' },
  { id: 'librewolf-overrides', browser: 'librewolf', label: 'Overrides file discipline',
    sends: 'Every override that loosens a default can re-open tracking or make your fingerprint unique.',
    defaultState: 'off-by-default', hardened: 'Keep overrides few, commented, and re-read them after updates',
    where: 'librewolf.overrides.cfg in the profile folder', tradeoff: true, action: 'guard' },
  { id: 'brave-sponsored-images', browser: 'brave', label: 'Sponsored new-tab images (separate toggle)',
    sends: 'Separate from sponsored sites: a sponsored background image on some new tabs, catalog downloaded per country.',
    defaultState: 'on-by-default', hardened: 'Off (Show sponsored images)',
    where: 'New Tab → Customize → Background Image', tradeoff: false, action: 'switch-off' },
  { id: 'brave-sponsored-sites', browser: 'brave', label: 'Sponsored top sites (separate toggle)',
    sends: 'Separate from sponsored images: sponsored site tiles among top sites on the new-tab page.',
    defaultState: 'on-by-default', hardened: 'Off (Show sponsored sites)',
    where: 'New Tab → Customize → Top Sites', tradeoff: false, action: 'switch-off' },
  { id: 'brave-fingerprinting-https-cookies', browser: 'brave', label: 'Shields fingerprinting, HTTPS upgrade, cookies',
    sends: 'Fingerprinting signals are farbled; HTTP can be upgraded; third-party cookies blocked by default. Each is its own setting.',
    defaultState: 'on-by-default', hardened: 'Fingerprinting on (Strict breaks more sites); HTTPS Strict; block third-party cookies',
    where: 'Settings → Shields', tradeoff: true, action: 'keep-on' },
  { id: 'brave-safe-browsing', browser: 'brave', label: 'Safe Browsing (Google, proxied on desktop)',
    sends: 'Partial URL hashes are checked against phishing/malware lists; on desktop Brave proxies this so Google does not see your IP directly.',
    defaultState: 'on-by-default', hardened: 'Keep on for phishing protection, or off knowingly losing the warning',
    where: 'Settings → Privacy and security → Security → Safe Browsing', tradeoff: true, action: 'choose' },
  { id: 'brave-google-push-spellcheck-cast', browser: 'brave', label: 'Google push messaging, cloud spellcheck, Cast/media router',
    sends: 'Push messaging routes site notifications via Google; enhanced spellcheck sends typed text to Google; Cast discovers devices on your network.',
    defaultState: 'off-by-default', hardened: 'Verify each off unless you use it',
    where: 'Settings → Privacy and security; Settings → Languages → Spell check; Settings → Extensions → Media Router', tradeoff: true, action: 'verify-off' },
  { id: 'brave-preload-prediction', browser: 'brave', label: 'Network prediction / page preloading',
    sends: 'Preloading can fetch pages you never visit, revealing likely destinations to sites and the network.',
    defaultState: 'off-by-default', hardened: 'Off / No preloading',
    where: 'Settings → Privacy and security → Cookies and other site data → Preload pages', tradeoff: false, action: 'verify-off' },
  { id: 'brave-vpn-talk-playlist', browser: 'brave', label: 'Brave VPN, Talk, Playlist, Speedreader, Wayback',
    sends: 'Optional surfaces: VPN routes traffic via its provider when on; Talk calls via Brave servers; Playlist/others fetch content you add.',
    defaultState: 'opt-in', hardened: 'Leave unused surfaces off/hidden; know the provider sees routed traffic when VPN is on',
    where: 'Settings → Extensions / Appearance → Customize toolbar', tradeoff: true, action: 'verify-off' },
  { id: 'librewolf-total-cookie-protection', browser: 'librewolf', label: 'Total Cookie Protection + tracking-parameter stripping',
    sends: 'Cookies are partitioned per site and known tracking parameters are stripped from URLs, limiting cross-site profiles.',
    defaultState: 'on-by-default', hardened: 'Keep on; per-site exception only when a login breaks',
    where: 'Settings → Privacy & Security → Enhanced Tracking Protection', tradeoff: true, action: 'keep-on' },
  { id: 'librewolf-history-autofill-cache', browser: 'librewolf', label: 'Search/form history, autofill, disk cache',
    sends: 'Search and form history and autofill are off, and no disk cache is written, so less browsing residue persists.',
    defaultState: 'removed-by-default', hardened: 'Already off — know the convenience tradeoff',
    where: 'Settings → Privacy & Security → History / Forms', tradeoff: true, action: 'verify-off' },
];

export interface ChecklistProgress {
  total: number;
  done: number;
  /** Switch-off items still sending by default and not marked done. */
  stillSending: PrivacyToggle[];
  /** Opt-in/off items not yet verified — could be on; never claim clean. */
  unverified: PrivacyToggle[];
  /** Guard items (session restore, updates) not yet confirmed. */
  guardsOpen: PrivacyToggle[];
  /** One honest line. Safe to speak as-is. */
  summary: string;
}

export function togglesFor(browser: BrowserId): PrivacyToggle[] {
  return PRIVACY_TOGGLES.filter((t) => t.browser === browser);
}

export function checklistProgress(browser: BrowserId, doneIds: string[]): ChecklistProgress {
  const items = togglesFor(browser);
  const done = new Set(doneIds.filter((id) => items.some((t) => t.id === id)));
  const open = items.filter((t) => !done.has(t.id));
  const stillSending = open.filter((t) => t.action === 'switch-off' && t.defaultState === 'on-by-default');
  const unverified = open.filter((t) => t.action === 'verify-off');
  const guardsOpen = open.filter((t) => t.action === 'guard');
  const name = browser === 'brave' ? 'Brave' : 'LibreWolf';
  const parts: string[] = [];
  if (stillSending.length) parts.push(`${stillSending.length} default-on item(s) still to switch off: ${stillSending.map((t) => t.label).join('; ')}`);
  if (guardsOpen.length) parts.push(`${guardsOpen.length} safety guard(s) unconfirmed: ${guardsOpen.map((t) => t.label).join('; ')}`);
  if (unverified.length) parts.push(`${unverified.length} opt-in item(s) not yet verified off`);
  const rest = open.filter((t) => t.action === 'keep-on' || t.action === 'choose');
  if (rest.length) parts.push(`${rest.length} keep-on/choice item(s) not yet checked`);
  const summary = parts.length === 0
    ? `${name}: every item on this list is checked (${done.size}/${items.length}). That covers this list only — extensions and sites you granted can still see what you gave them.`
    : `${name}: ${parts.join('. ')}. (${done.size}/${items.length} checked)`;
  return { total: items.length, done: done.size, stillSending, unverified, guardsOpen, summary };
}

// --- Persistence: marks live on this device only. AnF never reads or
// writes a real browser profile; the user flips toggles in the browser,
// then marks them here. Receipt is the user's own record. ---
export const BROWSER_PRIVACY_KEY = 'anf.browser-privacy.v1';
export type BrowserPrivacyState = Record<BrowserId, string[]>;

export function emptyBrowserPrivacyState(): BrowserPrivacyState {
  return { brave: [], librewolf: [] };
}

export function loadBrowserPrivacyState(
  storage: Pick<Storage, 'getItem'>,
): BrowserPrivacyState {
  try {
    const raw = storage.getItem(BROWSER_PRIVACY_KEY);
    if (!raw) return emptyBrowserPrivacyState();
    const parsed = JSON.parse(raw) as Partial<BrowserPrivacyState>;
    const clean = (browser: BrowserId, ids: unknown): string[] =>
      Array.isArray(ids)
        ? ids.filter((id): id is string =>
            typeof id === 'string' && togglesFor(browser).some((t) => t.id === id))
        : [];
    return { brave: clean('brave', parsed.brave), librewolf: clean('librewolf', parsed.librewolf) };
  } catch {
    return emptyBrowserPrivacyState();
  }
}

export function saveBrowserPrivacyState(
  storage: Pick<Storage, 'setItem'>,
  state: BrowserPrivacyState,
): void {
  storage.setItem(BROWSER_PRIVACY_KEY, JSON.stringify(state));
}

export function browserPrivacyReceipt(state: BrowserPrivacyState, date: string): string {
  const lines = [`Browser privacy checklist — ${date}`, ''];
  for (const browser of ['brave', 'librewolf'] as BrowserId[]) {
    const progress = checklistProgress(browser, state[browser]);
    lines.push(progress.summary, '');
    for (const t of togglesFor(browser)) {
      lines.push(`- [${state[browser].includes(t.id) ? 'x' : ' '}] ${t.label} — ${t.hardened} (${t.where})`);
    }
    lines.push('');
  }
  lines.push('Marks are self-reported unless a scan detected them; detection and Apply read/write only the local profile on this machine, nothing sent anywhere.');
  return lines.join('\n');
}

// --- Functioning layer: local detection, deep links, apply, re-scan ---
// Detection/apply run native-side (browser_privacy.rs) against the user's
// own profile on this machine. Nothing is sent anywhere.
export type DetectedStatus = 'hardened' | 'needs-change' | 'unknown';
export interface DetectedItem { id: string; status: DetectedStatus; evidence: string; applyable: boolean }
export interface BrowserScan { browser: BrowserId; profile: string; items: DetectedItem[]; note: string }

/** Exact settings page per item, opened in that browser on tap. */
export const SETTINGS_LINKS: Record<string, string> = {
  'brave-p3a': 'brave://settings/privacy', 'brave-daily-ping': 'brave://settings/privacy',
  'brave-diagnostics': 'brave://settings/privacy', 'brave-sponsored-ads': 'brave://settings/privacy',
  'brave-rewards': 'brave://settings/rewards', 'brave-web-discovery': 'brave://settings/search',
  'brave-search-suggestions': 'brave://settings/appearance', 'brave-leo-history': 'brave://settings/leo',
  'brave-wallet-web3': 'brave://settings/appearance', 'brave-location': 'brave://settings/content/location',
  'brave-translate': 'brave://settings/languages', 'brave-shields-aggressive': 'brave://settings/shields',
  'brave-session-restore': 'brave://settings/getStarted', 'brave-webrtc': 'brave://settings/privacy',
  'brave-secure-dns': 'brave://settings/security', 'brave-clear-on-exit': 'brave://settings/clearBrowserData',
  'brave-sync': 'brave://settings/braveSync', 'brave-extensions': 'brave://settings/extensions',
  'brave-site-permissions': 'brave://settings/content', 'brave-passwords-autofill': 'brave://settings/autofill',
  'brave-background-apps': 'brave://settings/system', 'brave-search-engine': 'brave://settings/search',
  'brave-tor-ipfs': 'brave://settings/extensions', 'brave-safe-browsing': 'brave://settings/security',
  'brave-preload-prediction': 'brave://settings/cookies',
  'librewolf-telemetry': 'about:preferences#privacy', 'librewolf-sponsored': 'about:preferences#home',
  'librewolf-tracking': 'about:preferences#privacy', 'librewolf-safe-browsing': 'about:preferences#privacy',
  'librewolf-sync-search': 'about:preferences#sync', 'librewolf-session-restore': 'about:preferences#general',
  'librewolf-rfp': 'about:preferences#privacy', 'librewolf-https-only': 'about:preferences#privacy',
  'librewolf-doh': 'about:preferences#privacy', 'librewolf-drm': 'about:preferences#general',
  'librewolf-updates': 'about:preferences#general', 'librewolf-total-cookie-protection': 'about:preferences#privacy',
  'librewolf-history-autofill-cache': 'about:preferences#privacy', 'librewolf-letterboxing': 'about:config',
  'librewolf-overrides': 'about:config',
};
export function settingsLink(id: string): string | null { return SETTINGS_LINKS[id] ?? null; }

/** Before/after diff between two scans — the re-scan receipt. */
export function diffScans(before: BrowserScan | null, after: BrowserScan): string[] {
  if (!before) return [`First scan of ${after.profile}: ${after.items.filter((i) => i.status === 'hardened').length} hardened, ${after.items.filter((i) => i.status === 'needs-change').length} need change, ${after.items.filter((i) => i.status === 'unknown').length} unknown (browser default).`];
  const prev = new Map(before.items.map((i) => [i.id, i.status]));
  const lines: string[] = [];
  for (const item of after.items) {
    const was = prev.get(item.id);
    if (was && was !== item.status) lines.push(`${item.id}: ${was} → ${item.status} (${item.evidence})`);
  }
  return lines.length ? lines : ['Re-scan: no detected change since last scan.'];
}
