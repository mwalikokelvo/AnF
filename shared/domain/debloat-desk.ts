// Debloat Desk — original scan / review / apply engine for Windows settings.
//
// Studied pattern (Dec 2026 short-form tutorial + the open-source tool it
// demonstrates, and that tool's public README): check the PC without
// changing anything, review a grouped list, tick what should go, apply,
// then read every value back and report what worked, what failed and what
// needs a restart. Settings with a documented default can be put back;
// uninstalled apps cannot, and the UI must say so before it starts.
//
// This catalogue is written for AnF from documented Windows settings; it
// is not copied from any other tool's rule file. The native side
// (windows/src-tauri/src/debloat.rs) carries the same id -> path/value
// table as an exact allowlist: the web layer can only ask for a
// catalogue id and "apply" or "restore", never an arbitrary registry
// write, and every native mutation needs a one-use native Windows
// confirmation naming the exact targets. Entries a user adds through
// a plugin file are not in the native table: they can be reviewed and
// exported as a .reg file, but never read or written natively.

export type DebloatCategory =
  | 'Ads' | 'AI' | 'Appearance' | 'Edge' | 'Explorer' | 'Gaming'
  | 'Privacy' | 'System' | 'Taskbar' | 'Updates';

export type RegValue = number | string;
export type RestartNeed = 'none' | 'explorer' | 'system';

export interface DebloatEntry {
  id: string;
  category: DebloatCategory;
  title: string;
  /** Plain words shown when the row is selected. */
  plain: string;
  /** Registry key, e.g. HKCU\Software\... */
  path: string;
  valueName: string;
  valueType: 'DWORD' | 'String';
  /** What "apply" writes; the scan compares the PC against this. */
  recommended: RegValue;
  /** What "restore" writes. null = delete the value (documented default
   *  is "value absent"). undefined = cannot be put back from here. */
  restore?: RegValue | null;
  restart: RestartNeed;
  /** Machine-wide / policy key: needs the app run as administrator. */
  admin: boolean;
  /** Ticked after a scan unless a profile decides otherwise. */
  defaultSelected: boolean;
  /** Variants of one choice: ticking one unticks the others. */
  group?: string;
  /** Honest floor / caveat, shown with the row. */
  caveat?: string;
  source: 'catalogue' | 'plugin';
}

const E = (
  id: string, category: DebloatCategory, title: string, plain: string,
  path: string, valueName: string, recommended: RegValue,
  extra: Partial<DebloatEntry> = {},
): DebloatEntry => ({
  id, category, title, plain, path, valueName,
  valueType: typeof recommended === 'string' ? 'String' : 'DWORD',
  recommended, restore: null, restart: 'none',
  admin: path.startsWith('HKLM'), defaultSelected: true,
  source: 'catalogue', ...extra,
});

const CDM = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager';
const ADV = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced';
const POL = 'HKLM\\SOFTWARE\\Policies\\Microsoft';
const EDGE = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge';

export const DEBLOAT_CATALOGUE: DebloatEntry[] = [
  // Ads & suggestions
  E('ads-start-recommendations', 'Ads', 'Start menu recommendations off',
    'Stops Windows suggesting apps and files in the Start menu Recommended section.',
    ADV, 'Start_IrisRecommendations', 0, { restart: 'explorer' }),
  E('ads-start-account-notifications', 'Ads', 'Start menu account nags off',
    'Stops account-related notification badges and prompts inside Start.',
    ADV, 'Start_AccountNotifications', 0, { restart: 'explorer' }),
  E('ads-tips-suggestions', 'Ads', 'Tips and suggestions off',
    'Stops the "get tips and suggestions" cards Windows shows while you use the PC.',
    CDM, 'SubscribedContent-338387Enabled', 0),
  E('ads-settings-suggestions', 'Ads', 'Settings suggested content off',
    'Stops suggested-content banners inside the Settings app.',
    CDM, 'SubscribedContent-338393Enabled', 0),
  E('ads-settings-suggestions-2', 'Ads', 'Settings recommendations off',
    'Stops a second family of recommendation cards in Settings home.',
    CDM, 'SubscribedContent-353694Enabled', 0),
  E('ads-lock-screen-tips', 'Ads', 'Lock screen tips and ads off',
    'Stops tips, tricks and promotional overlays on the lock screen picture.',
    CDM, 'RotatingLockScreenOverlayEnabled', 0),
  E('ads-explorer-sync-notifications', 'Ads', 'Explorer sync-provider ads off',
    'Stops File Explorer showing promotional sync-provider notifications.',
    ADV, 'ShowSyncProviderNotifications', 0, { restart: 'explorer' }),
  E('ads-tailored-experiences', 'Ads', 'Tailored experiences off',
    'Stops Windows using diagnostic data to tailor tips, ads and recommendations.',
    'HKCU\\Software\\Policies\\Microsoft\\Windows\\CloudContent',
    'DisableTailoredExperiencesWithDiagnosticData', 1),
  E('ads-consumer-features', 'Ads', 'Promoted apps do not install themselves',
    'Stops Windows automatically installing promoted consumer apps and games. Needs administrator.',
    'HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\CloudContent',
    'DisableWindowsConsumerFeatures', 1),
  E('ads-welcome-experience', 'Ads', 'Welcome experience after updates off',
    'Stops the "welcome" highlight screens Windows shows after some updates.',
    CDM, 'SubscribedContent-310093Enabled', 0),
  // AI features
  E('ai-copilot-taskbar', 'AI', 'Copilot taskbar button hidden',
    'Removes the Copilot button from the taskbar. Copilot itself is not uninstalled.',
    ADV, 'ShowCopilotButton', 0, { restart: 'explorer' }),
  E('ai-copilot-off', 'AI', 'Windows Copilot turned off',
    'Disables Windows Copilot for this user account by policy.',
    'HKCU\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot',
    'TurnOffWindowsCopilot', 1, { restart: 'system' }),
  E('ai-recall-off', 'AI', 'Recall snapshots off (machine policy)',
    'Turns off Recall AI data analysis for the whole machine. Needs administrator.',
    `${POL}\\Windows\\WindowsAI`, 'DisableAIDataAnalysis', 1,
    { restart: 'system', caveat: 'Only matters on Copilot+ PCs with Recall; harmless elsewhere.' }),
  E('ai-click-to-do-off', 'AI', 'Click to Do off',
    'Disables the Click to Do AI overlay for this user account.',
    'HKCU\\Software\\Policies\\Microsoft\\Windows\\WindowsAI',
    'DisableClickToDo', 1),
  E('ai-edge-copilot-sidebar', 'AI', 'Edge Copilot sidebar off (machine policy)',
    'Hides the Copilot / sidebar hub in Microsoft Edge. Needs administrator.',
    EDGE, 'HubsSidebarEnabled', 0),
  // Edge
  E('edge-shopping-assistant', 'Edge', 'Edge shopping assistant off',
    'Stops Edge price-comparison and shopping popups. Needs administrator.',
    EDGE, 'EdgeShoppingAssistantEnabled', 0),
  E('edge-startup-boost', 'Edge', 'Edge Startup boost off',
    'Stops Edge pre-launching at sign-in so it "opens faster" while using memory.',
    EDGE, 'StartupBoostEnabled', 0),
  E('edge-background-mode', 'Edge', 'Edge background mode off',
    'Stops Edge and its apps continuing to run after every Edge window is closed.',
    EDGE, 'BackgroundModeEnabled', 0),
  E('edge-first-run', 'Edge', 'Edge first-run screens hidden',
    'Skips Edge welcome / import prompts on first launch. Needs administrator.',
    EDGE, 'HideFirstRunExperience', 1),
  E('edge-default-browser-prompt', 'Edge', 'Edge default-browser nag off',
    'Stops Edge repeatedly asking to become the default browser. Needs administrator.',
    EDGE, 'DefaultBrowserSettingsCampaignEnabled', 0),
  // Privacy
  E('privacy-advertising-id', 'Privacy', 'Advertising ID off',
    'Stops apps using a per-user advertising ID to profile you across apps.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo',
    'Enabled', 0),
  E('privacy-app-launch-tracking', 'Privacy', 'App-launch tracking off',
    'Stops Windows tracking app launches to improve Start and search results.',
    ADV, 'Start_TrackProgs', 0, { restart: 'explorer' }),
  E('privacy-activity-history', 'Privacy', 'Activity history publishing off',
    'Stops Windows publishing your activity timeline. Needs administrator.',
    `${POL}\\Windows\\System`, 'PublishUserActivities', 0),
  E('privacy-diagnostic-basic', 'Privacy', 'Diagnostic data to required level',
    'Sets diagnostic data to the required (basic) level by policy. Needs administrator.',
    `${POL}\\Windows\\DataCollection`, 'AllowTelemetry', 1,
    { caveat: 'Honest floor: on Home/Pro, required diagnostic data cannot be turned fully off; 0 is honoured only on Enterprise/Education.' }),
  E('privacy-location-deny', 'Privacy', 'Location access denied by default',
    'Sets the per-user location consent to Deny; apps can still be allowed one by one in Settings.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\DeviceAccess\\Global\\{BFA794E4-F964-4FDB-90F6-51056BFE4B44}',
    'Value', 'Deny'),
  E('privacy-bing-start-search', 'Privacy', 'Web results in Start search off',
    'Stops Start search sending your typed queries to Bing for web results.',
    'HKCU\\Software\\Policies\\Microsoft\\Windows\\Explorer',
    'DisableSearchBoxSuggestions', 1, { restart: 'explorer' }),
  // Explorer
  E('explorer-file-extensions', 'Explorer', 'File extensions always shown',
    'Shows .pdf, .docx and friends in File Explorer so files cannot disguise their type.',
    ADV, 'HideFileExt', 0, { restore: 1, restart: 'explorer' }),
  E('explorer-hidden-files', 'Explorer', 'Hidden files shown',
    'Shows hidden files and folders in File Explorer.',
    ADV, 'Hidden', 1, { restore: 2, restart: 'explorer', defaultSelected: false }),
  E('explorer-classic-context-menu', 'Explorer', 'Classic right-click menu',
    'Brings back the full Windows 10 style right-click menu in Explorer.',
    'HKCU\\Software\\Classes\\CLSID\\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\\InprocServer32',
    '(Default)', '', { restart: 'explorer', defaultSelected: false }),
  E('explorer-open-this-pc', 'Explorer', 'Explorer opens at This PC',
    'File Explorer opens at This PC instead of Home / Quick access.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced',
    'LaunchTo', 1, { restore: 2, restart: 'explorer', defaultSelected: false }),
  // Taskbar
  E('taskbar-widgets-off', 'Taskbar', 'Widgets / news button hidden',
    'Removes the widgets and news button from the taskbar.',
    ADV, 'TaskbarDa', 0, { restart: 'explorer' }),
  E('taskbar-chat-off', 'Taskbar', 'Chat (Teams) button hidden',
    'Removes the Chat button from the taskbar.',
    ADV, 'TaskbarMn', 0, { restart: 'explorer' }),
  E('taskbar-search-hide', 'Taskbar', 'Search box hidden',
    'Hides the taskbar search box entirely. Search still works from Start.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Search',
    'SearchboxTaskbarMode', 0, { restore: 2, restart: 'explorer', group: 'taskbar-search', defaultSelected: false }),
  E('taskbar-search-icon', 'Taskbar', 'Search as icon only',
    'Shrinks taskbar search to a single icon.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Search',
    'SearchboxTaskbarMode', 1, { restore: 2, restart: 'explorer', group: 'taskbar-search', defaultSelected: false }),
  E('taskbar-align-left', 'Taskbar', 'Taskbar aligned left',
    'Moves Start and taskbar icons to the left, Windows 10 style.',
    ADV, 'TaskbarAl', 0, { restore: 1, restart: 'explorer', defaultSelected: false }),
  E('taskbar-end-task', 'Taskbar', 'End task on taskbar right-click',
    'Adds "End task" to the right-click menu of taskbar app icons.',
    `${ADV}\\TaskbarDeveloperSettings`, 'TaskbarEndTask', 1,
    { restart: 'explorer', defaultSelected: false }),
  // Appearance
  E('appearance-dark-apps', 'Appearance', 'Dark mode for apps',
    'Sets app theme to dark for this user.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
    'AppsUseLightTheme', 0, { restore: 1, group: 'app-theme', defaultSelected: false }),
  E('appearance-light-apps', 'Appearance', 'Light mode for apps',
    'Sets app theme to light for this user.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
    'AppsUseLightTheme', 1, { restore: 1, group: 'app-theme', defaultSelected: false }),
  E('appearance-transparency-off', 'Appearance', 'Transparency effects off',
    'Turns off acrylic transparency, which can help older hardware feel faster.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
    'EnableTransparency', 0, { restore: 1, defaultSelected: false }),
  // Gaming
  E('gaming-game-dvr-off', 'Gaming', 'Background game recording off',
    'Stops Windows recording gameplay in the background (Game DVR).',
    'HKCU\\System\\GameConfigStore', 'GameDVR_Enabled', 0, { restore: 1 }),
  E('gaming-app-capture-off', 'Gaming', 'Game Bar capture off',
    'Stops Game Bar capturing clips and screenshots of games.',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR',
    'AppCaptureEnabled', 0, { restore: 1 }),
  E('gaming-power-throttling-off', 'Gaming', 'Power throttling off (machine)',
    'Stops Windows throttling background work for power saving. Needs administrator; can cost battery.',
    'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling',
    'PowerThrottlingOff', 1, { restart: 'system', defaultSelected: false }),
  // System
  E('system-verbose-logon', 'System', 'Verbose sign-in status',
    'Shows exactly what Windows is doing during sign-in and shutdown. Needs administrator.',
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
    'VerboseStatus', 1, { defaultSelected: false }),
  E('system-bsod-details', 'System', 'Detailed blue-screen info',
    'Shows technical parameters on the blue screen instead of only a sad face. Needs administrator.',
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
    'DisplayParameters', 1, { defaultSelected: false }),
  E('system-restart-apps-off', 'System', 'Do not reopen apps at sign-in',
    'Stops Windows automatically restarting apps that were open at shutdown.',
    'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon',
    'RestartApps', 0, { restore: 1 }),
  // Updates
  E('updates-no-auto-reboot-logged-on', 'Updates', 'No forced restart while signed in',
    'Windows Update will not auto-restart while a user is signed in. Needs administrator.',
    `${POL}\\Windows\\WindowsUpdate\\AU`, 'NoAutoRebootWithLoggedOnUsers', 1),
  E('updates-delivery-optimization-local', 'Updates', 'Update peer sharing off',
    'Stops this PC downloading updates from / uploading to other PCs on the internet. Needs administrator.',
    `${POL}\\Windows\\DeliveryOptimization`, 'DODownloadMode', 0),
];

// ---------------------------------------------------------------- scan

export type RowState = 'available' | 'applied' | 'ignored' | 'unknown';

export interface ScanRow {
  entry: DebloatEntry;
  /** Current value on the PC; undefined = value absent, null = unreadable. */
  current: RegValue | undefined | null;
  state: RowState;
}

export function classify(
  entry: DebloatEntry,
  current: RegValue | undefined | null,
  ignored: ReadonlySet<string>,
): RowState {
  if (ignored.has(entry.id)) return 'ignored';
  if (current === null) return 'unknown';
  return current === entry.recommended ? 'applied' : 'available';
}

export function scanRows(
  entries: DebloatEntry[],
  values: ReadonlyMap<string, RegValue | undefined | null>,
  ignored: ReadonlySet<string>,
): ScanRow[] {
  return entries.map((entry) => {
    const current = values.has(entry.id) ? values.get(entry.id)! : null;
    return { entry, current, state: classify(entry, current, ignored) };
  });
}

// ------------------------------------------------------------- selection

export interface Profile {
  name: string;
  /** Entry ids a scan should tick by itself. */
  tweaks: string[];
  /** Store app package families recorded from another PC. Apps are
   *  never pre-ticked — not by default, not by profile — because
   *  removal has no undo; the user ticks each one on this PC. */
  apps: string[];
}

/** Initial ticks after a scan. Ignored and already-applied rows are never
 *  ticked for applying; group variants keep only the first ticked. */
export function initialSelection(rows: ScanRow[], profile?: Profile | null): Set<string> {
  const ticked = new Set<string>();
  const groups = new Set<string>();
  for (const row of rows) {
    if (row.state !== 'available') continue;
    const wanted = profile
      ? profile.tweaks.includes(row.entry.id)
      : row.entry.defaultSelected;
    if (!wanted) continue;
    if (row.entry.group) {
      if (groups.has(row.entry.group)) continue;
      groups.add(row.entry.group);
    }
    ticked.add(row.entry.id);
  }
  return ticked;
}

/** Toggle one row, honouring ignored rows and group exclusivity. */
export function toggleSelection(
  rows: ScanRow[], ticked: ReadonlySet<string>, id: string,
): Set<string> {
  const next = new Set(ticked);
  const row = rows.find((r) => r.entry.id === id);
  // Ignored rows and unreadable rows are never tickable: you cannot
  // review a change whose current value could not be read.
  if (!row || row.state === 'ignored' || row.state === 'unknown') return next;
  if (next.has(id)) { next.delete(id); return next; }
  if (row.entry.group) {
    for (const other of rows) {
      if (other.entry.group === row.entry.group) next.delete(other.entry.id);
    }
  }
  next.add(id);
  return next;
}

/** Search filter: ticked rows stay ticked even when filtered out, so a
 *  selection can be collected across several searches. */
export function filterRows(rows: ScanRow[], query: string): ScanRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((r) =>
    r.entry.title.toLowerCase().includes(q) ||
    r.entry.category.toLowerCase().includes(q) ||
    r.entry.plain.toLowerCase().includes(q));
}

// ----------------------------------------------------------------- apply

export interface ApplyStep {
  entry: DebloatEntry;
  action: 'apply' | 'restore';
  /** Value to write; null = delete the value. */
  write: RegValue | null;
}

export function planSteps(
  rows: ScanRow[], ticked: ReadonlySet<string>, action: 'apply' | 'restore',
): ApplyStep[] {
  const steps: ApplyStep[] = [];
  for (const row of rows) {
    if (!ticked.has(row.entry.id) || row.state === 'ignored') continue;
    if (action === 'apply') {
      if (row.state === 'applied' || row.state === 'unknown') continue;
      steps.push({ entry: row.entry, action, write: row.entry.recommended });
    } else {
      if (row.state !== 'applied') continue;
      if (row.entry.restore === undefined) continue; // cannot be put back
      steps.push({ entry: row.entry, action, write: row.entry.restore });
    }
  }
  return steps;
}

export interface StepResult {
  id: string;
  title: string;
  action: 'apply' | 'restore';
  ok: boolean;
  /** What readback actually found; the verdict is based on this, never
   *  on the write merely not throwing. */
  readback: RegValue | undefined | null;
  /** Value before the write; undefined = was absent, null = not read.
   *  This is the undo receipt: what to put back, per item. */
  before?: RegValue | undefined | null;
  path?: string;
  valueName?: string;
  error?: string;
  restart: RestartNeed;
  admin: boolean;
}

export function verdictFor(step: ApplyStep, readback: RegValue | undefined | null,
  error?: string, before?: RegValue | undefined | null): StepResult {
  const ok = !error && readback === (step.write === null ? undefined : step.write);
  return {
    id: step.entry.id, title: step.entry.title, action: step.action,
    ok, readback, before, path: step.entry.path, valueName: step.entry.valueName,
    error, restart: step.entry.restart, admin: step.entry.admin,
  };
}

const fmtValue = (v: RegValue | undefined | null): string =>
  v === undefined ? 'absent' : v === null ? 'not read' : JSON.stringify(v);

export interface RunReport {
  results: StepResult[];
  applied: number;
  failed: number;
  needsExplorerRestart: boolean;
  needsSystemRestart: boolean;
  /** Failures that are probably just missing administrator rights. */
  adminFailures: string[];
}

export function buildReport(results: StepResult[]): RunReport {
  const ok = results.filter((r) => r.ok);
  return {
    results,
    applied: ok.length,
    failed: results.length - ok.length,
    needsExplorerRestart: ok.some((r) => r.restart === 'explorer'),
    needsSystemRestart: ok.some((r) => r.restart === 'system'),
    adminFailures: results.filter((r) => !r.ok && r.admin).map((r) => r.title),
  };
}

export function reportToText(report: RunReport): string {
  const lines = [
    `Debloat Desk report: ${report.applied} applied, ${report.failed} failed.`,
  ];
  for (const r of report.results) {
    lines.push(r.ok
      ? `[ok] ${r.action} ${r.title} (was ${fmtValue(r.before)}, now ${fmtValue(r.readback)}; readback verified)`
      : `[failed] ${r.action} ${r.title}${r.error ? ` — ${r.error}` : ' — readback did not match'}`);
  }
  if (report.results.some((r) => r.ok)) {
    lines.push('Undo receipt: each [ok] line names the value before the change. ' +
      'To undo, tick the row in "Already applied" and choose "Restore ticked defaults", ' +
      'or open the row and tap "Undo now". App removals have no undo.');
  }
  if (report.adminFailures.length) {
    lines.push(`Needs administrator (run AnF as administrator, then retry): ${report.adminFailures.join('; ')}`);
  }
  if (report.needsExplorerRestart) lines.push('Some changes show after Windows Explorer restarts. Nothing restarts on its own.');
  if (report.needsSystemRestart) lines.push('Some changes need a full restart to take effect.');
  return lines.join('\n');
}

// ------------------------------------------------------------------ apps

export interface InstalledApp {
  name: string;
  packageFamily: string;
  nonRemovable: boolean;
  isFramework: boolean;
  isResourcePackage: boolean;
}

/** Packages Windows needs; removal is refused here and again natively. */
export const PROTECTED_PACKAGE_PREFIXES = [
  'Microsoft.WindowsStore', 'Microsoft.StorePurchaseApp',
  'Microsoft.DesktopAppInstaller', 'Microsoft.Windows.ShellExperienceHost',
  'Microsoft.Windows.StartMenuExperienceHost', 'Microsoft.Windows.Search',
  'Microsoft.Windows.SecHealthUI', 'Microsoft.SecHealthUI',
  'Microsoft.Windows.CloudExperienceHost', 'Microsoft.AAD.BrokerPlugin',
  'Microsoft.AccountsControl', 'Microsoft.Windows.CredDialogHost',
  'Microsoft.Windows.OOBENetworkCaptivePortal', 'Microsoft.VCLibs',
  'Microsoft.NET.', 'Microsoft.UI.Xaml', 'Microsoft.WindowsAppRuntime',
  'Microsoft.LockApp', 'Microsoft.Windows.ContentDeliveryManager',
  'Microsoft.Windows.Client.CBS', 'MicrosoftWindows.Client.WebExperience',
  'Microsoft.Windows.PeopleExperienceHost',
  'Microsoft.Windows.NarratorQuickStart', 'Microsoft.MicrosoftEdge.Stable',
];

export function appRemovalRefusal(app: InstalledApp): string | null {
  if (app.nonRemovable) return 'Windows marks this package non-removable.';
  if (app.isFramework) return 'Framework package other apps depend on.';
  if (app.isResourcePackage) return 'Resource package other apps depend on.';
  const family = app.packageFamily.toLowerCase();
  if (PROTECTED_PACKAGE_PREFIXES.some((p) => family.startsWith(p.toLowerCase()))) {
    return 'Protected: Windows or the Store needs this package.';
  }
  return null;
}

/** Known bloatware candidates, marked — never ticked by default. */
export const BLOATWARE_CANDIDATES = [
  'Microsoft.BingNews', 'Microsoft.BingWeather', 'Microsoft.GetHelp',
  'Microsoft.Getstarted', 'Microsoft.MicrosoftSolitaireCollection',
  'Microsoft.MicrosoftOfficeHub', 'Microsoft.People', 'Microsoft.Todos',
  'Microsoft.WindowsFeedbackHub', 'Microsoft.WindowsMaps',
  'Microsoft.XboxGamingOverlay', 'Microsoft.Xbox.TCUI',
  'Microsoft.YourPhone', 'Clipchamp.Clipchamp', 'MicrosoftTeams',
  'Microsoft.Copilot', 'Microsoft.BingSearch',
];

export function isBloatwareCandidate(app: InstalledApp): boolean {
  const family = app.packageFamily.toLowerCase();
  return BLOATWARE_CANDIDATES.some((c) => family.startsWith(c.toLowerCase()));
}

// -------------------------------------------------------- profiles/files

export function parseProfile(text: string): Profile {
  const raw = JSON.parse(text) as Partial<Profile>;
  if (!raw || typeof raw !== 'object') throw new Error('Profile is not a JSON object.');
  const strings = (v: unknown) => Array.isArray(v)
    ? v.filter((x): x is string => typeof x === 'string') : [];
  return {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Untitled profile',
    tweaks: strings(raw.tweaks),
    apps: strings(raw.apps),
  };
}

/** Save-this-PC-as-profile: the tweak list is the state the PC reached
 *  (every applied entry), not only what one run changed. The app list
 *  can only hold what a run removed — an app already gone is invisible
 *  to the inventory and cannot be written down. */
export function profileFromState(
  name: string, rows: ScanRow[], removedApps: string[],
): Profile {
  return {
    name,
    tweaks: rows.filter((r) => r.state === 'applied').map((r) => r.entry.id),
    apps: [...removedApps],
  };
}

/** Plugin catalogue: a plain JSON file of extra entries. A section whose
 *  id already exists replaces the built-in one, so a plugin can correct
 *  an entry instead of only adding. A file that cannot be read is one
 *  missing plugin, not a crash — callers catch and report. */
export function mergePluginEntries(
  base: DebloatEntry[], pluginText: string,
): { entries: DebloatEntry[]; added: number; replaced: number } {
  const raw = JSON.parse(pluginText) as unknown;
  if (!Array.isArray(raw)) throw new Error('Plugin file must be a JSON array of entries.');
  const entries = [...base];
  let added = 0; let replaced = 0;
  for (const item of raw) {
    const entry = validatePluginEntry(item, new Set(base.map((e) => e.path)));
    const at = entries.findIndex((e) => e.id === entry.id);
    if (at >= 0) { entries[at] = entry; replaced++; }
    else { entries.push(entry); added++; }
  }
  return { entries, added, replaced };
}

const CATEGORIES: DebloatCategory[] = [
  'Ads', 'AI', 'Appearance', 'Edge', 'Explorer', 'Gaming',
  'Privacy', 'System', 'Taskbar', 'Updates',
];

export function validatePluginEntry(item: unknown, knownPaths?: ReadonlySet<string>): DebloatEntry {
  const o = item as Record<string, unknown>;
  const str = (k: string) => {
    if (typeof o?.[k] !== 'string' || !(o[k] as string).trim()) {
      throw new Error(`Plugin entry missing "${k}".`);
    }
    const v = o[k] as string;
    // No control characters anywhere: a newline in a title would
    // inject lines into the exported .reg file.
    if (/[\u0000-\u001f\u007f]/.test(v) || v.length > 512) {
      throw new Error(`Plugin entry "${k}" has control characters or is too long.`);
    }
    return v;
  };
  const regValue = (v: unknown, k: string): RegValue => {
    if (typeof v === 'number') {
      if (!Number.isInteger(v) || v < 0 || v > 0xffffffff) {
        throw new Error(`Plugin entry "${k}" must be a DWORD (0..4294967295).`);
      }
      return v;
    }
    if (typeof v === 'string' && v.length <= 512 &&
        !/[\u0000-\u001f\u007f]/.test(v)) return v;
    throw new Error(`Plugin entry "${k}" must be a DWORD or short string.`);
  };
  const recommended = regValue(o.recommended, 'recommended');
  if (!/^[A-Za-z0-9._-]+$/.test(str('id'))) {
    throw new Error('Plugin entry "id" may use letters, numbers, dot, dash, underscore.');
  }
  const path = str('path');
  if (!/^(HKCU|HKLM)\\[A-Za-z0-9 _\\.\-{}()]+$/.test(path) ||
      (!knownPaths?.has(path) &&
        /\\(Run|RunOnce|RunServices|Winlogon|Image File Execution Options)(\\|$)/i.test(path))) {
    // Persistence / logon keys are never debloat settings. The native
    // allowlist refuses them too; this fails earlier and louder.
    throw new Error(`Plugin entry path not allowed: ${path}`);
  }
  const category = CATEGORIES.includes(o.category as DebloatCategory)
    ? (o.category as DebloatCategory) : 'System';
  return {
    id: str('id'), category, title: str('title'),
    plain: typeof o.plain === 'string' ? o.plain : '',
    path, valueName: str('valueName'),
    valueType: typeof recommended === 'string' ? 'String' : 'DWORD',
    recommended,
    restore: o.restore === null ? null
      : o.restore === undefined ? undefined : regValue(o.restore, 'restore'),
    restart: o.restart === 'explorer' || o.restart === 'system' ? o.restart : 'none',
    admin: path.startsWith('HKLM'),
    // A plugin never pre-ticks itself; the user ticks it after review.
    defaultSelected: false,
    group: typeof o.group === 'string' ? o.group : undefined,
    source: 'plugin',
  };
}

// ------------------------------------------------------------ AI explain

/** Optional second opinion, off by default. The payload is only the one
 *  selected entry's name and technical details — never a scan of the PC,
 *  never the installed-app list, never profile or ignore data. */
export function explainPayload(entry: DebloatEntry): Record<string, unknown> {
  return {
    title: entry.title, category: entry.category, plain: entry.plain,
    path: entry.path, valueName: entry.valueName,
    recommended: entry.recommended, restore: entry.restore ?? null,
    restart: entry.restart, admin: entry.admin,
  };
}

// ------------------------------------------------------------- .reg file

/** Portable export: the ticked selection as a .reg file the user can
 *  carry to another PC and merge by hand. Honest label included. */
export function selectionToRegFile(steps: ApplyStep[]): string {
  const lines = [
    'Windows Registry Editor Version 5.00',
    '',
    '; Exported from AnF Debloat Desk. Review before merging.',
    '; Restore values are in the app; this file only applies.',
    '',
  ];
  const hive = (p: string) => p
    .replace(/^HKCU\\/, 'HKEY_CURRENT_USER\\')
    .replace(/^HKLM\\/, 'HKEY_LOCAL_MACHINE\\');
  for (const step of steps) {
    lines.push(`; ${step.entry.title.replace(/[\r\n]+/g, ' ')}`);
    lines.push(`[${hive(step.entry.path)}]`);
    const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const name = step.entry.valueName === '(Default)'
      ? '@' : `"${esc(step.entry.valueName)}"`;
    if (step.write === null) lines.push(`${name}=-`);
    else if (typeof step.write === 'number') {
      if (!Number.isInteger(step.write) || step.write < 0 || step.write > 0xffffffff) {
        throw new Error(`Cannot export ${step.entry.id}: not a DWORD value.`);
      }
      lines.push(`${name}=dword:${step.write.toString(16).padStart(8, '0')}`);
    } else {
      lines.push(`${name}="${esc(step.write)}"`);
    }
    lines.push('');
  }
  return lines.join('\r\n');
}

// ------------------------------------------------- external debloat tools

/** A third-party debloater the user may run themselves. AnF never
 *  downloads, launches, or preselects anything in it: the entry is a
 *  reviewed pointer plus the safety checklist that must be shown
 *  before the link, so the honest warnings travel with the name. */
export interface ExternalDebloatTool {
  id: string;
  name: string;
  /** Official source only (the project's own repository). */
  url: string;
  licence: string;
  portable: boolean;
  /** Must stay false: apps are ticked by the user, never for them. */
  preselectsApps: false;
  checked: string;
  warnings: string[];
}

export const EXTERNAL_DEBLOAT_TOOLS: ExternalDebloatTool[] = [
  {
    id: 'bloatynosy-origin',
    name: 'Bloatynosy Origin',
    url: 'https://github.com/builtbybel/Bloatynosy',
    licence: 'MIT',
    portable: true,
    preselectsApps: false,
    checked: '2026-12-31',
    warnings: [
      'Portable MIT tool: download only from its official GitHub releases; it runs without installing.',
      'It never preselects apps for removal; settings it preselects still need your review one by one.',
      'Create a system restore point first, before applying anything.',
      'Uninstalling an app has no undo inside the tool; reinstalling is the only way back.',
      'Removal is not permanent against Windows updates, which may reinstall bundled apps.',
    ],
  },
];

/** Ordered checklist shown before the official link. */
export function externalToolChecklist(tool: ExternalDebloatTool): string[] {
  return [
    `Get ${tool.name} (${tool.licence}${tool.portable ? ', portable' : ''}) only from ${tool.url}`,
    ...tool.warnings,
  ];
}

/** Problems that would make an external-tool entry unsafe to ship. */
export function validateExternalDebloatTools(
  tools: ExternalDebloatTool[] = EXTERNAL_DEBLOAT_TOOLS,
): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const t of tools) {
    if (ids.has(t.id)) problems.push(`duplicate id ${t.id}`);
    ids.add(t.id);
    if (!t.url.startsWith('https://github.com/'))
      problems.push(`${t.id}: official GitHub source only`);
    if (t.preselectsApps !== false)
      problems.push(`${t.id}: must never preselect apps`);
    if (!t.licence.trim()) problems.push(`${t.id}: licence missing`);
    const text = t.warnings.join(' ');
    if (!/restore point first/i.test(text))
      problems.push(`${t.id}: restore-point-first warning missing`);
    if (!/no undo/i.test(text))
      problems.push(`${t.id}: uninstall-no-undo warning missing`);
    if (!/not permanent/i.test(text))
      problems.push(`${t.id}: not-permanent-vs-updates warning missing`);
  }
  return problems;
}
