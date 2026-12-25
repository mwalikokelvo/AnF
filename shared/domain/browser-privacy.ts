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
}

export const PRIVACY_TOGGLES: PrivacyToggle[] = [
  // --- Brave: sends something to Brave by default ---
  { id: 'brave-p3a', browser: 'brave', label: 'Privacy-preserving product analytics (P3A)',
    sends: 'Anonymous bucketed answers about feature use to Brave; designed so answers cannot identify you.',
    defaultState: 'on-by-default', hardened: 'Off',
    where: 'Settings → Privacy and security → Data collection', tradeoff: false },
  { id: 'brave-daily-ping', browser: 'brave', label: 'Daily usage ping',
    sends: 'Once a day on first launch: platform, channel, version, daily/weekly/monthly-active flags, install week/date. No identifiers, per Brave.',
    defaultState: 'on-by-default', hardened: 'Off',
    where: 'Settings → Privacy and security → Data collection', tradeoff: false },
  { id: 'brave-diagnostics', browser: 'brave', label: 'Diagnostic / crash reports',
    sends: 'Crash dumps to Brave when the browser crashes. Pre-ticked on the welcome screen; off if declined there.',
    defaultState: 'on-by-default', hardened: 'Off',
    where: 'Settings → Privacy and security → Data collection', tradeoff: false },
  { id: 'brave-sponsored-ads', browser: 'brave', label: 'Sponsored ads (new-tab images & sponsored sites)',
    sends: 'Downloads a per-country sponsored catalog; shows a sponsored image about every 4th new tab. Brave says interactions are not collected.',
    defaultState: 'on-by-default', hardened: 'Off (Enable Sponsored Ads)',
    where: 'brave://settings/privacy, plus New Tab → Customize → Background Image / Top Sites', tradeoff: false },
  { id: 'brave-cards-news', browser: 'brave', label: 'New-tab cards / Brave News',
    sends: 'Fetches news/feed cards for the new-tab page; sources you pick decide what is requested.',
    defaultState: 'on-by-default', hardened: 'Off (Show Brave News / cards)',
    where: 'New Tab → Customize → Brave News / Cards', tradeoff: false },
  // --- Brave: off / opt-in, verify they stayed off ---
  { id: 'brave-rewards', browser: 'brave', label: 'Brave Rewards / Brave Ads',
    sends: 'Opt-in only. If enabled, ad catalogs and anonymous confirmation logs (brave://rewards-internals) exist; custodial link shares data with that partner.',
    defaultState: 'opt-in', hardened: 'Leave off; if on, all Ads Settings off',
    where: 'Settings → Rewards → Ads Settings', tradeoff: false },
  { id: 'brave-web-discovery', browser: 'brave', label: 'Web Discovery Project',
    sends: 'Opt-in only. If on, contributes anonymous search queries, result clicks, visited URLs and time-on-page to build Brave Search index (STAR protocol).',
    defaultState: 'opt-in', hardened: 'Off',
    where: 'Settings → Search engine → Web Discovery Project', tradeoff: false },
  { id: 'brave-search-suggestions', browser: 'brave', label: 'Search suggestions in address bar',
    sends: 'If on, partial typed text is sent to the search engine before Enter. Prediction service is off by default in Brave.',
    defaultState: 'off-by-default', hardened: 'Off (autocomplete / prediction service)',
    where: 'Settings → Privacy and security / Appearance → Show autocomplete suggestions', tradeoff: false },
  { id: 'brave-leo-history', browser: 'brave', label: 'Leo AI history',
    sends: 'Chats are processed on Brave servers (not retained/trained on, per Brave); history itself is stored only on-device until cleared.',
    defaultState: 'opt-in', hardened: 'History off or Clear Leo data; hide Leo if unused',
    where: 'Settings → Leo → Clear Leo data', tradeoff: false },
  { id: 'brave-wallet-web3', browser: 'brave', label: 'Web3 wallet',
    sends: 'Nothing until a wallet is created/used; then chain RPC providers see addresses and requests. Hiding the icon does not disable it — Group Policy does (desktop).',
    defaultState: 'off-by-default', hardened: 'Do not create; hide icon; Group Policy disable if unwanted',
    where: 'Settings → Appearance → Customize toolbar (hide); Group Policy (disable)', tradeoff: false },
  { id: 'brave-location', browser: 'brave', label: 'Location permission',
    sends: 'Sites only get location after a per-site prompt; a granted site receives precise coordinates from the OS.',
    defaultState: 'off-by-default', hardened: 'Ask / Block; review granted sites',
    where: 'Settings → Privacy and security → Site and Shields settings → Location', tradeoff: true },
  { id: 'brave-translate', browser: 'brave', label: 'Brave Translate',
    sends: 'Page text is sent to Brave self-hosted Lingvanex server when you translate; Brave says no caching and no model training on it.',
    defaultState: 'opt-in', hardened: 'Use knowingly, or disable offer-to-translate for sensitive pages',
    where: 'Settings → Languages → Offer to translate', tradeoff: true },
  { id: 'brave-shields-aggressive', browser: 'brave', label: 'Shields: trackers & ads blocking',
    sends: 'Blocks third-party ads/trackers and farbles fingerprinting signals. Aggressive also blocks first-party ads (incl. Brave Search ads).',
    defaultState: 'on-by-default', hardened: 'Aggressive; fingerprinting on; HTTPS upgrade Strict',
    where: 'Settings → Shields', tradeoff: true },
  // --- LibreWolf: hardened by default, verify + know the tradeoffs ---
  { id: 'librewolf-telemetry', browser: 'librewolf', label: 'Telemetry / crash reports / studies',
    sends: 'Nothing: telemetry, crash reporting, Normandy/studies and recommendations are disabled/removed; no data-collection infrastructure.',
    defaultState: 'removed-by-default', hardened: 'Already off — nothing to flip',
    where: 'librewolf.net/docs/features (verify only)', tradeoff: false },
  { id: 'librewolf-sponsored', browser: 'librewolf', label: 'Sponsored content & search suggestions',
    sends: 'Nothing: sponsored home content, Mozilla VPN ads, extension recommendations and urlbar search suggestions/ads are removed/disabled.',
    defaultState: 'removed-by-default', hardened: 'Already off — nothing to flip',
    where: 'librewolf.net/docs/features (verify only)', tradeoff: false },
  { id: 'librewolf-tracking', browser: 'librewolf', label: 'Tracking protection + uBlock Origin',
    sends: 'Strict tracking protection plus bundled uBlock Origin with custom lists; cookies/site data deleted on close by default.',
    defaultState: 'on-by-default', hardened: 'Keep Strict; per-site exception only when a login breaks',
    where: 'Settings → Privacy & Security', tradeoff: true },
  { id: 'librewolf-safe-browsing', browser: 'librewolf', label: 'Google Safe Browsing',
    sends: 'Disabled by default (privacy/censorship concern), so no partial URL hashes go to Google — and no phishing-list warning either.',
    defaultState: 'removed-by-default', hardened: 'Know the tradeoff; re-enable only deliberately',
    where: 'about:config (deliberate opt-in only)', tradeoff: true },
  { id: 'librewolf-sync-search', browser: 'librewolf', label: 'Sync & default search',
    sends: 'Firefox Sync disabled unless explicitly enabled; privacy-respecting engines (DuckDuckGo/Searx) included instead of Google.',
    defaultState: 'off-by-default', hardened: 'Leave Sync off unless needed',
    where: 'Settings → Sync / Search', tradeoff: false },
];

export interface ChecklistProgress {
  total: number;
  done: number;
  /** Items still sending something by default and not yet marked done. */
  stillSending: PrivacyToggle[];
  /** One honest line. Safe to speak as-is. */
  summary: string;
}

export function togglesFor(browser: BrowserId): PrivacyToggle[] {
  return PRIVACY_TOGGLES.filter((t) => t.browser === browser);
}

export function checklistProgress(browser: BrowserId, doneIds: string[]): ChecklistProgress {
  const items = togglesFor(browser);
  const done = new Set(doneIds.filter((id) => items.some((t) => t.id === id)));
  const stillSending = items.filter(
    (t) => t.defaultState === 'on-by-default' && t.id !== 'brave-shields-aggressive'
      && t.id !== 'librewolf-tracking' && !done.has(t.id),
  );
  const summary = stillSending.length === 0
    ? `${browser === 'brave' ? 'Brave' : 'LibreWolf'}: nothing on this list still sends by default (${done.size}/${items.length} checked).`
    : `${browser === 'brave' ? 'Brave' : 'LibreWolf'}: ${stillSending.length} default-on item(s) still to switch off: ${stillSending.map((t) => t.label).join('; ')}.`;
  return { total: items.length, done: done.size, stillSending, summary };
}
