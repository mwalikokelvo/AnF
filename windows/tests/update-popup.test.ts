import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  androidReleaseNotice, claimUpdateDownload, compareVersions, loadPrefs, parsePrefs, pickAndroidRelease,
  newerAndroidRelease, releaseUpdateDownload, resolveBuildIdentity, runManualUpdateCheck, runUpdateCheck, updateDownloadInFlight,
  briefNotes, savePrefs, shouldCloseCheck, shouldShowUpdate, truncateNotes, UPDATE_CLOSE_CHECK_MIN_MS, UPDATE_SNOOZE_MS,
  type PrefsStorage, type UpdateOffer,
} from '../src/workspace/update-popup';

const offer = (latest: string, current = '0.1.67'): UpdateOffer => ({ current, latest });
const memory = (): PrefsStorage & { value: string | null } => ({
  value: null,
  getItem() { return this.value; },
  setItem(_key, value) { this.value = value; },
});

test('semver: newer, equal, older, prerelease, build metadata', () => {
  assert.equal(compareVersions('0.1.68', '0.1.67'), 1);
  assert.equal(compareVersions('0.1.67', '0.1.67'), 0);
  assert.equal(compareVersions('v0.1.66', '0.1.67'), -1);
  assert.equal(compareVersions('0.2.0', '0.1.99'), 1);
  assert.equal(compareVersions('1.0.0-beta', '1.0.0'), -1, 'prerelease is older than its release');
  assert.equal(compareVersions('1.0.0-beta.2', '1.0.0-beta.10'), -1);
  assert.equal(compareVersions('1.0.0-alpha', '1.0.0-alpha.1'), -1);
  assert.equal(compareVersions('1.0.0+build.5', '1.0.0'), 0, 'build metadata is ignored');
  assert.equal(compareVersions('garbage', '1.0.0'), null);
  assert.equal(compareVersions('1.0', '1.0.0'), null);
});

test('popup shows only for a newer version', () => {
  assert.equal(shouldShowUpdate(offer('0.1.68'), {}, 0), true);
  assert.equal(shouldShowUpdate(offer('0.1.67'), {}, 0), false, 'equal never pops');
  assert.equal(shouldShowUpdate(offer('0.1.66'), {}, 0), false, 'older never pops');
  assert.equal(shouldShowUpdate(offer('0.1.68-beta'), {}, 0), true);
  assert.equal(shouldShowUpdate(offer('not-a-version'), {}, 0), false, 'malformed never pops');
});

test('skip and snooze persist; a newer version pops again', () => {
  const storage = memory();
  savePrefs({ skipped: '0.1.68' }, storage);
  assert.equal(shouldShowUpdate(offer('0.1.68'), loadPrefs(storage), 0), false, 'skipped stays skipped');
  assert.equal(shouldShowUpdate(offer('0.1.69'), loadPrefs(storage), 0), true, 'newer than skipped pops');

  const now = 1_000_000;
  savePrefs({ snoozedVersion: '0.1.68', snoozeUntil: now + UPDATE_SNOOZE_MS }, storage);
  const prefs = loadPrefs(storage);
  assert.equal(shouldShowUpdate(offer('0.1.68'), prefs, now + 1000), false, 'snoozed for 24h');
  assert.equal(shouldShowUpdate(offer('0.1.68'), prefs, now + UPDATE_SNOOZE_MS + 1), true, 'snooze expires');
  assert.equal(shouldShowUpdate(offer('0.1.69'), prefs, now + 1000), true, 'newer than snoozed pops at once');
  assert.deepEqual(parsePrefs('not json'), {}, 'corrupt prefs are ignored, not fatal');
  assert.deepEqual(parsePrefs('{"skipped":42,"snoozeUntil":"soon"}'), {});
});

test('offline, rate-limited and malformed checks are silent', async () => {
  const shown = new Set<string>();
  assert.equal(await runUpdateCheck(async () => { throw new Error('offline'); }, {}, 0, shown), null);
  assert.equal(await runUpdateCheck(async () => null, {}, 0, shown), null);
  const result = { offer: offer('0.1.68'), update: async () => ({ message: 'ok' }) };
  assert.equal(await runUpdateCheck(async () => result, {}, 0, shown), result);
  assert.equal(await runUpdateCheck(async () => result, {}, 0, new Set(['0.1.68'])), null,
    'once per version per session');
  assert.equal(await runUpdateCheck(async () => result, { skipped: '0.1.68' }, 0, shown), null);
});

const digest = `sha256:${'a'.repeat(64)}`;
const androidRelease = (version: string, extra: Record<string, unknown> = {}) => ({
  tag_name: `v${version}`, draft: false, prerelease: true,
  html_url: `https://github.com/mwalikokelvo/AnF/releases/tag/v${version}`,
  published_at: '2026-12-22T10:00:00Z', body: 'What changed.',
  assets: [{
    name: `AnF-Android-${version}.apk`, size: 14_283_741, state: 'uploaded', digest,
    browser_download_url: `https://github.com/mwalikokelvo/AnF/releases/download/v${version}/AnF-Android-${version}.apk`,
  }],
  ...extra,
});

test('Android pick: exact contract APK from the prerelease channel', () => {
  const pick = pickAndroidRelease([androidRelease('0.1.66'), androidRelease('0.1.68')], '0.1.67');
  assert.equal(pick?.offer.latest, '0.1.68');
  assert.equal(pick?.offer.sizeLabel, '14 MB');
  assert.match(pick?.assetUrl ?? '', /AnF-Android-0\.1\.68\.apk$/);
  assert.equal(pickAndroidRelease([androidRelease('0.1.67')], '0.1.67'), null, 'equal is not an update');
  assert.equal(pickAndroidRelease([androidRelease('0.1.66')], '0.1.67'), null, 'older is not an update');
  assert.equal(pickAndroidRelease({ message: 'rate limited' }, '0.1.67'), null, 'malformed answer');
  assert.equal(pickAndroidRelease(null, '0.1.67'), null);
  for (const bad of [
    androidRelease('0.1.68', { draft: true }),
    androidRelease('0.1.68', { tag_name: 'anf-test-v0.1.68' }),
    androidRelease('0.1.68', { html_url: 'https://evil.example/releases/tag/v0.1.68' }),
    androidRelease('0.1.68', { assets: [{ name: 'AnF-Android-0.1.68-debug.apk', size: 1, state: 'uploaded', digest, browser_download_url: 'https://github.com/mwalikokelvo/AnF/releases/download/v0.1.68/AnF-Android-0.1.68-debug.apk' }] }),
    androidRelease('0.1.68', { assets: [{ name: 'AnF-Android-0.1.68.apk', size: 1, state: 'uploaded', browser_download_url: 'https://github.com/mwalikokelvo/AnF/releases/download/v0.1.68/AnF-Android-0.1.68.apk' }] }),
  ]) assert.equal(pickAndroidRelease([bad], '0.1.67'), null, JSON.stringify(bad.tag_name));
});

test('Android pick: preview channel seen, labelled, never loops', () => {
  // Live shape Dec 25 2026: previews of 0.1.67 (base-version APK name, full
  // preview tag in the address) over plain v0.1.66.
  const preview = (full: string) => ({
    tag_name: `v${full}`, draft: false, prerelease: true,
    html_url: `https://github.com/mwalikokelvo/AnF/releases/tag/v${full}`,
    published_at: '2026-12-25T08:49:34Z', body: 'Preview.',
    assets: [{
      name: 'AnF-Android-0.1.67.apk', size: 14_365_717, state: 'uploaded', digest,
      browser_download_url: `https://github.com/mwalikokelvo/AnF/releases/download/v${full}/AnF-Android-0.1.67.apk`,
    }],
  });
  const list = [preview('0.1.67-christmas-preview'), preview('0.1.67-christmas-preview.2'), androidRelease('0.1.66')];
  const pick = pickAndroidRelease(list, '0.1.66');
  assert.equal(pick?.offer.latest, '0.1.67-christmas-preview.2', 'newest preview wins');
  assert.equal(pick?.assetUrl,
    'https://github.com/mwalikokelvo/AnF/releases/download/v0.1.67-christmas-preview.2/AnF-Android-0.1.67.apk');
  assert.equal(pickAndroidRelease(list, '0.1.67'), null, 'known plain install: silent, no loop');
  assert.equal(pickAndroidRelease(list, '0.1.68'), null, 'newer local is never offered an older preview');
  // Plain release of the same base beats its previews.
  assert.equal(pickAndroidRelease([androidRelease('0.1.67'), ...list], '0.1.66')?.offer.latest, '0.1.67');
  // Non-preview suffixes stay off contract.
  assert.equal(pickAndroidRelease([preview('0.1.68-beta')], '0.1.67'), null);
  assert.equal(pickAndroidRelease([preview('0.1.68-notpreview')], '0.1.67'), null);
  assert.equal(pickAndroidRelease([preview('0.1.68-christmas-preview-')], '0.1.67'), null, 'trailing hyphen');
  assert.equal(pickAndroidRelease([preview('0.1.68-christmas-preview..2')], '0.1.67'), null, 'empty identifier');
});

test('skipping a preview does not skip the plain release of its base', () => {
  const storage = memory();
  savePrefs({ skipped: '0.1.67-christmas-preview.2' }, storage);
  const prefs = loadPrefs(storage);
  assert.equal(shouldShowUpdate(offer('0.1.67-christmas-preview.2', '0.1.66'), prefs, 0), false);
  assert.equal(shouldShowUpdate(offer('0.1.67', '0.1.66'), prefs, 0), true, 'plain release still pops');
  assert.equal(shouldShowUpdate(offer('0.1.67-christmas-preview.2', '0.1.67'), {}, 0), false,
    'same-base preview never pops over the base install');
});

test('build identity: preview offered plain, plain never loop-nagged, unknown once', () => {
  const preview = (full: string) => ({
    tag_name: `v${full}`, draft: false, prerelease: true,
    html_url: `https://github.com/mwalikokelvo/AnF/releases/tag/v${full}`,
    published_at: '2026-12-25T08:49:34Z', body: 'Preview.',
    assets: [{
      name: 'AnF-Android-0.1.67.apk', size: 14_365_717, state: 'uploaded', digest,
      browser_download_url: `https://github.com/mwalikokelvo/AnF/releases/download/v${full}/AnF-Android-0.1.67.apk`,
    }],
  });
  // Review P2: preview.2 reporting plain 0.1.67 was never offered stable.
  const plain = [androidRelease('0.1.67')];
  const offered = pickAndroidRelease(plain, '0.1.67-christmas-preview.2');
  assert.equal(offered?.offer.latest, '0.1.67');
  assert.equal(offered?.assetUrl,
    'https://github.com/mwalikokelvo/AnF/releases/download/v0.1.67/AnF-Android-0.1.67.apk');
  assert.equal(shouldShowUpdate(offered!.offer, {}, 0), true, 'plain over preview pops');
  // Later same-base preview offered to a preview install, never to plain.
  const later = [preview('0.1.67-christmas-preview.3')];
  assert.equal(pickAndroidRelease(later, '0.1.67-christmas-preview.2')?.offer.latest,
    '0.1.67-christmas-preview.3');
  assert.equal(pickAndroidRelease(later, '0.1.67'), null, 'plain never offered its base preview');
  assert.equal(pickAndroidRelease(plain, '0.1.67'), null, 'plain never re-offered its base');
  // Unknown identity (pre-stamp): plain same-base only with the once flag,
  // and the popup trusts the picker where base comparison would suppress.
  assert.equal(pickAndroidRelease(plain, '0.1.67', {sameBasePlainOnce: false}), null);
  const once = pickAndroidRelease(plain, '0.1.67', {sameBasePlainOnce: true});
  assert.equal(once?.offer.latest, '0.1.67');
  assert.equal(shouldShowUpdate(once!.offer, {}, 0), true);
  assert.equal(shouldShowUpdate({...once!.offer, newer: undefined}, {}, 0), false,
    'without picker proof, equal versions still never pop');
  assert.equal(pickAndroidRelease(later, '0.1.67', {sameBasePlainOnce: true}), null,
    'unknown identity is never offered a same-base preview');
  // Identity resolution: stamp beats persisted, only this base counts.
  assert.equal(resolveBuildIdentity('0.1.67-christmas-preview.2', '0.1.67', '0.1.67'),
    '0.1.67-christmas-preview.2');
  assert.equal(resolveBuildIdentity('', '0.1.67-christmas-preview.2', '0.1.67'),
    '0.1.67-christmas-preview.2');
  assert.equal(resolveBuildIdentity('0.1.68', '0.1.67', '0.1.67'), '0.1.67');
  assert.equal(resolveBuildIdentity('garbage', '0.1.67-beta', '0.1.67'), null);
  assert.equal(resolveBuildIdentity(null, null, '0.1.67'), null);
});

test("what's new: max 3 brief plain bullets, this platform only, never HTML", () => {
  const body = [
    '## Download', '- Windows: run the .exe installer', '- Android: install the APK',
    '## What changed', '- **Faster** wake word', '- [Clearer](https://example.com) popup',
    '- Fixed a crash', '- A fourth change that must not show',
    'SHA256SUMS are below. Verify the checksum before installing.',
    '## Linux', '- Linux-only fix',
  ].join('\n');
  assert.deepEqual(briefNotes(body, 'Android'),
    ['Faster wake word', 'Clearer popup', 'Fixed a crash']);
  assert.deepEqual(briefNotes(body, 'Linux'),
    ['Linux-only fix', 'Faster wake word', 'Clearer popup'],
    'own-platform section first, then generic; download lines never show');
  assert.equal(truncateNotes(null), '');
  assert.ok(briefNotes('x'.repeat(2000), 'Windows')[0].length <= 90);
  const popup = readFileSync(new URL('../src/workspace/update-popup.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(popup, /innerHTML/, 'notes render via textContent only');
  assert.match(popup, /text: note/);
  assert.match(popup, /do not uninstall first/);
  const updates = readFileSync(new URL('../src/workspace/updates.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(updates, /open_url|in browser|download page/i,
    'never rerouted to a browser or download page');
});

test('wired on launch on both surfaces; download stays a tap', () => {
  const main = readFileSync(new URL('../src/workspace/main.ts', import.meta.url), 'utf8');
  assert.match(main, /startDesktopUpdatePopup\(root\)/);
  const android = readFileSync(new URL('../../android/web/main.ts', import.meta.url), 'utf8');
  assert.match(android, /startUpdatePopup\(root/);
  // The metadata endpoint lives in native code; the WebView stays local-only.
  const releaseCheck = readFileSync(new URL('../../android/java/com/coucou/workspace/AndroidReleaseCheck.java', import.meta.url), 'utf8');
  assert.match(releaseCheck, /api\.github\.com\/repos\/mwalikokelvo\/AnF\/releases\?per_page=30/);
  assert.match(android, /checkUpdate!\(id\)/);
  // Dec 28, 2026: one tap downloads in-app on both surfaces — progress,
  // Pause/Resume, SHA-256 — never a browser reroute for the update file.
  assert.match(android, /downloadUpdate!\(id,pick\.assetUrl,String\(pick\.sizeBytes\),pick\.digest\)/);
  assert.doesNotMatch(android, /openUpdate/);
  assert.match(android, /Downloading the update inside AnF/);
  const popup = readFileSync(new URL('../src/workspace/update-popup.ts', import.meta.url), 'utf8');
  assert.match(popup, /UPDATE_CHECK_INTERVAL_MS = 6 \* 60 \* 60 \* 1000/);
  assert.match(popup, /'Download now'/);
  assert.match(popup, /'Remind me later'/);
  assert.match(popup, /'Skip version'/);
  // Close check: hidden window / page unload, throttled, popup waits on reopen.
  assert.match(popup, /visibilitychange/);
  assert.match(popup, /pagehide/);
  assert.match(popup, /shouldCloseCheck/);
  // Manual click always answers, even past a skip/snooze.
  assert.match(popup, /runManualUpdateCheck/);
  assert.match(android, /Check for updates/);
  assert.match(android, /runManualUpdateCheck\(root,checkAndroidUpdate,/);
  // A checksum mismatch surfaces as the plain error and offers no installer:
  // the desktop step only returns the Open-installer next tap after
  // update_download resolves, and Rust deletes a mismatched .part.
  const updates = readFileSync(new URL('../src/workspace/updates.ts', import.meta.url), 'utf8');
  assert.ok(updates.indexOf("invoke<string>('update_download'") < updates.indexOf("label:'Open installer'"));
  const rust = readFileSync(new URL('../src-tauri/src/updates.rs', import.meta.url), 'utf8');
  assert.match(rust, /did not match the release's SHA-256, so it was deleted/);
});

test('close check is throttled, not a repeat of the launch check', () => {
  assert.equal(shouldCloseCheck(Number.NEGATIVE_INFINITY, 0), true, 'first close checks');
  assert.equal(shouldCloseCheck(1_000, 1_000 + UPDATE_CLOSE_CHECK_MIN_MS - 1), false);
  assert.equal(shouldCloseCheck(1_000, 1_000 + UPDATE_CLOSE_CHECK_MIN_MS), true);
});

test("what's new seeded leaks: sections, walls, markdown, caps", () => {
  const body = [
    'Windows', '---', '- Tray icon redrawn', '### Fixed', '- Windows tray crash fixed',
    '**Android**', '- Android-only gesture', 'Linux:', '- Ubuntu package tweaked',
    '## What changed', '- Syncs between Android and Windows', '- Download manager resumes',
    '- Signed-in state persists', '- Assets load faster', '- Faster wake word',
    'SHA256SUMS', '- Verify the file hash: abc', '## Licence',
    '- Permission is hereby granted to anyone', '- MIT licence terms apply',
    '---', '- [ ] Task box item', '![shot](https://x/y.png)', '- See [the guide][1] &amp; tips',
    '[1]: https://example.com', '| Windows | file |', '~~~', '- fenced secret', '~~~',
    '    - indented code line', 'v0.1.68', '84 MB',
  ].join('\n');
  const android = briefNotes(body, 'Android');
  assert.deepEqual(android, ['Android-only gesture', 'Syncs between Android and Windows', 'Download manager resumes']);
  const windows = briefNotes(body, 'Windows');
  assert.deepEqual(windows, ['Tray icon redrawn', 'Windows tray crash fixed', 'Syncs between Android and Windows'],
    'setext/bold/label sections and deeper generic headings stay platform-scoped');
  assert.deepEqual(briefNotes(body, null).slice(0, 2), ['Download manager resumes', 'Signed-in state persists'],
    'unknown platform: generic lines only, useful feature lines kept');
  assert.ok(!briefNotes(body, 'Linux').join(' ').includes('Windows tray'));
  // Multi-platform heading naming this platform keeps its lines.
  assert.deepEqual(briefNotes('## Windows & Linux\n- Shared desktop fix', 'Linux'), ['Shared desktop fix']);
  assert.deepEqual(briefNotes('## Windows & Linux\n- Shared desktop fix', 'Android'), []);
  // Caps: 3 bullets, each <=90, joined <=240; duplicates collapse.
  const long = briefNotes([`a${'x'.repeat(200)}`, `b${'y'.repeat(200)}`, `c${'z'.repeat(200)}`, 'd short'].join('\n'), 'Windows');
  assert.equal(long.length, 3);
  assert.ok(long.every(b => b.length <= 90) && long.join(' ').length <= 240, long.join(' ').length);
  assert.deepEqual(briefNotes('- Same fix\n- same fix\n- Other fix', 'Windows'), ['Same fix', 'Other fix']);
  assert.deepEqual(briefNotes('## Download\n- Get the .deb package\n- Portable zip is ready', 'Linux'), []);
  assert.deepEqual(briefNotes("What's new:\n- Faster wake", 'Windows'), ['Faster wake']);
  // Joint headings, plain labels, substring traps, own section first.
  const joint = ['## Windows and Android', '- Shared sync fix',
    '## Shared improvements', '- Faster downloads for everyone',
    'Machine learning notes:', '- Smarter suggestions',
    'Android:', '- Android-only polish', 'Windows:', '- Windows-only polish',
    '- Android: labelled sync fix'].join('\n');
  assert.deepEqual(briefNotes(joint, 'Android'),
    ['Shared sync fix', 'Android-only polish', 'labelled sync fix']);
  assert.deepEqual(briefNotes(joint, 'Windows'),
    ['Shared sync fix', 'Windows-only polish', 'Faster downloads for everyone']);
  const noAsset = androidRelease('0.1.69', {assets: []});
  assert.equal(newerAndroidRelease([noAsset], '0.1.68')?.latest, '0.1.69');
  assert.equal(newerAndroidRelease([noAsset], '0.1.69'), null);
});

test('manual check answers honestly: notice, skip bypass, failure', async () => {
  const notice = 'Version 0.1.68 is available. No verified file for this Android device yet.';
  const result = { offer: { current: '0.1.67', latest: '0.1.67', newer: false, downloadable: false, notice },
    update: async () => ({ message: notice }) };
  let heard = '';
  const root = { querySelector: () => null } as unknown as HTMLElement;
  assert.equal(await runManualUpdateCheck(root, async () => result, { onNotice: m => { heard = m; } }), 'notice');
  assert.equal(heard, notice);
  assert.equal(shouldShowUpdate(result.offer, {}, 0), false, 'notice never pops automatically');
  assert.equal(await runManualUpdateCheck(root, async () => { throw new Error('offline'); }), 'failed');
  // Android notice wording: no-asset, ahead, current, none, malformed.
  const noAsset = [{ ...androidRelease('0.1.68'), assets: [] }];
  assert.match(androidReleaseNotice(noAsset, '0.1.67') ?? '', /No verified file for this Android device yet/);
  assert.match(androidReleaseNotice([androidRelease('0.1.66')], '0.1.67') ?? '', /ahead of it/);
  assert.match(androidReleaseNotice([androidRelease('0.1.67')], '0.1.67') ?? '', /latest published version/);
  assert.match(androidReleaseNotice([], '0.1.67') ?? '', /No release has been published yet/);
  assert.equal(androidReleaseNotice({ message: 'rate limited' }, '0.1.67'), null);
});

test('download yields panel: cancel/retry/details/disabled, one at a time', () => {
  const popup = readFileSync(new URL('../src/workspace/update-popup.ts', import.meta.url), 'utf8');
  assert.match(popup, /text: 'Cancel download'/);
  assert.match(popup, /bar\.hidden = false; bar\.removeAttribute\('value'\)/, 'progress shows at once');
  assert.match(popup, /kind === 'install'\) update\.textContent = retryLabel/, 'install retry, not re-download');
  assert.match(popup, /downloadable === false\) update\.disabled = true/, 'no-asset Download disabled');
  assert.match(popup, /class: 'update-popup-details'/, 'decluttered detail folded, not deleted');
  assert.match(popup, /Full release notes \(all platforms\)/);
  assert.match(popup, /Previous release:/);
  assert.equal(claimUpdateDownload(), true);
  assert.equal(updateDownloadInFlight(), true);
  assert.equal(claimUpdateDownload(), false, 'no hidden duplicate download');
  releaseUpdateDownload();
  assert.equal(updateDownloadInFlight(), false);
});

test("what's new bare headings and For/only labels never leak", () => {
  // Parallel-lane fixtures, kept: hierarchy, bare/bold labels, plural
  // download/checksum headings, SHA256SUMS never displaces a bullet.
  const nested = ['## Android', '### Improvements', '- Android polish',
    '## Download', '### Windows', '- Run the setup wizard',
    '## What changed', '- SHA256SUMS', '- Faster sync'].join('\n');
  assert.deepEqual(briefNotes(nested, 'Android'), ['Android polish', 'Faster sync']);
  const bare = ['**Windows**', '- Windows polish', 'Android',
    '- Android polish', '- Open the app faster'].join('\n');
  assert.deepEqual(briefNotes(bare, 'Android'), ['Android polish', 'Open the app faster']);
  const nested2 = ['## Downloads', '- Run the setup wizard',
    '## Checksums', '- abc', '## SHA256SUMS', '- def',
    '## What changed', '- Faster sync'].join('\n');
  assert.deepEqual(briefNotes(nested2, 'Windows'), ['Faster sync'],
    'plural download/checksum headings stay skipped');
  // Bare multiword headings open sections; bullets are never headings.
  const multi = ['Download instructions for Windows', '- Run setup',
    'For Android only', '- Android polish', 'Windows download',
    '- Windows polish', '## What changed', '- Faster sync'].join('\n');
  assert.deepEqual(briefNotes(multi, 'Android'), ['Android polish', 'Faster sync']);
  assert.deepEqual(briefNotes(multi, 'Windows'), ['Faster sync']);
  assert.deepEqual(briefNotes('SHA256SUMS\n- abc\nRelease notes\n- Faster sync', 'Windows'),
    ['Faster sync'], 'bare checksum heading skips its lines');
  assert.deepEqual(
    briefNotes('- Download manager resumes\n- Windows sync fix\n- Faster wake', 'Windows'),
    ['Windows sync fix', 'Download manager resumes', 'Faster wake'],
    'legit download bullets kept, never eaten as headings');
  // For/only platform labels, reference definitions, quoted/bold heads.
  const labelled = ['- For Android only: gesture polish',
    '- Windows only: tray polish', '- Faster sync'].join('\n');
  assert.deepEqual(briefNotes(labelled, 'Android'), ['gesture polish', 'Faster sync']);
  assert.deepEqual(briefNotes(labelled, 'Windows'), ['tray polish', 'Faster sync']);
  assert.deepEqual(briefNotes(
    '- Faster sync\n[1]: https://example.com\n[guide]: https://example.com/g\n- Clearer popup',
    'Windows'), ['Faster sync', 'Clearer popup'], 'reference definitions dropped');
  assert.deepEqual(briefNotes(
    '> ## Windows\n> - Tray polish\n> ## Android\n> - Gesture polish', 'Android'),
    ['Gesture polish'], 'blockquote headings still scope sections');
  assert.deepEqual(briefNotes('__Windows__\n- Tray polish\n__Android__\n- Gesture polish',
    'Android'), ['Gesture polish']);
  assert.deepEqual(briefNotes(
    '## Download\n- Android: get the file here\n## What changed\n- Faster sync', 'Android'),
    ['Faster sync'], 'a label never overrides a download wall');
  // Popup safety wins: safe focus, rect-based trap, honest no-asset,
  // distinct Cancel callback with Pause fallback.
  const popup = readFileSync(new URL('../src/workspace/update-popup.ts', import.meta.url), 'utf8');
  assert.match(popup, /later\.focus\(\); \/\/ safe default/, 'Later focused, never Download');
  assert.match(popup, /getClientRects/, 'trap survives fixed positioning');
  assert.match(popup, /downloadable === false \? null : h\('p', \{class: 'update-popup-installover'/,
    'no install-over line when nothing can be installed');
  assert.match(popup, /result\.cancel \?\? result\.pause/, 'Cancel wired, Pause fallback');
  const androidMain = readFileSync(new URL('../../android/web/main.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(androidMain, /anf-update-offered/,
    'unknown-identity marker is never burned at check time');
  assert.match(androidMain, /signed with the same key/);
});

test("what's new round 11: bold/italic heading forms never leak, features stay", () => {
  // Every emphasis spelling of a platform heading scopes its section:
  // bold, italic, bold-italic, nested, colon/period outside, two spans,
  // and a list item that is only the heading.
  const forms = [
    '**Windows**', '*Windows*', '***Windows***', '**_Windows_**', '*_Windows_*',
    '__Windows__', '_Windows_', '**Windows** :', '**Windows**.', '*Windows:*',
    '**Windows** **only**', '*Windows* *only*', '- **Windows**',
    '**Windows tray and notifications**', '*Windows tray and notifications*',
  ];
  for (const form of forms) {
    const body = `${form}\n- Tray polish\n**Android**\n- Gesture polish`;
    assert.deepEqual(briefNotes(body, 'Android'), ['Gesture polish'], form);
    assert.ok(!briefNotes(body, 'Android').join(' ').includes('*'), `no raw markdown: ${form}`);
  }
  // Italic strip regression guards: feature lines keep their words.
  assert.deepEqual(briefNotes('- *Faster* wake *word*\n- Clearer popup', 'Windows'),
    ['Faster wake word', 'Clearer popup'], 'two italic spans are a feature, not a heading');
  assert.deepEqual(briefNotes('*Faster wake word*\n- Clearer popup', 'Windows'),
    ['Faster wake word', 'Clearer popup'], 'italic-only feature stays a bullet');
  assert.deepEqual(briefNotes('- update_download resumes faster', 'Windows'),
    ['update_download resumes faster'], 'snake_case is not italic markup');
  assert.deepEqual(briefNotes('- **Windows** sync fix\n- Faster wake', 'Windows'),
    ['Windows sync fix', 'Faster wake'], 'bold lead-in bullet is not a heading');
  // A document-level generic heading escapes a download/checksum wall;
  // a generic subheading still nests under its platform section.
  assert.deepEqual(briefNotes('**Download**\n- Get the file\n**What\'s new**\n- Faster sync', 'Windows'),
    ['Faster sync']);
  assert.deepEqual(briefNotes('## Download\n**Windows**\n- Run the setup wizard\n## What changed\n- Faster sync', 'Windows'),
    ['Faster sync'], 'bold platform subheading under ## Download stays skipped');
  assert.deepEqual(briefNotes('**Android**\n**Improvements**\n- Gesture polish', 'Windows'), [],
    'generic subheading inherits its platform section');
  assert.deepEqual(briefNotes('**Android**\n**Improvements**\n- Gesture polish\n**Windows**\n- Tray polish', 'Windows'),
    ['Tray polish'], 'peer bold heading after a subheading still scopes');
  // Ambiguous aliases are heading/label words, not body-line platforms.
  assert.deepEqual(briefNotes('## Windows & Linux\n- Shared desktop fix', 'Linux'),
    ['Shared desktop fix'], 'own section decides; desktop is not Windows-only here');
  assert.deepEqual(briefNotes('- Desktop sync is faster\n- Win back your mornings\n- Faster wake', 'Android'),
    ['Desktop sync is faster', 'Win back your mornings', 'Faster wake']);
  assert.deepEqual(briefNotes('- Mac polish\n- Faster wake', 'Android'), ['Faster wake'],
    'a specific other-platform line still drops');
});

test("what's new round 12: skip never evicted, details parent restored, bare labels scoped", () => {
  // Bold/markdown/HTML generic headings nest under a ## skip parent and
  // inherit it; only a peer plain heading or a ## sibling exits skip.
  for (const form of ["**What's new**", "*What's new*", "What's new\n---",
      "<p><strong>What's new</strong></p>",
      "<details><summary>What's new</summary>"]) {
    const body = `## Download\n${form}\n- Secret generic\n## What changed\n- Faster sync`;
    assert.deepEqual(briefNotes(body, 'Android'), ['Faster sync'], form);
    assert.deepEqual(briefNotes(body, 'Windows'), ['Faster sync'], form);
  }
  assert.deepEqual(
    briefNotes("**Download**\n- Get the file\n**What's new**\n- Faster sync", 'Windows'),
    ['Faster sync'], 'peer bold heading still escapes a bold wall');
  assert.deepEqual(
    briefNotes('SHA256SUMS\n- abc\nRelease notes\n- Faster sync', 'Windows'),
    ['Faster sync'], 'peer bare heading still escapes a bare wall');
  // Generic HTML/details child inherits its parent; closing details
  // restores the parent section exactly (own, other, or generic).
  const detailsOther = "## Windows\n<details><summary>What's new</summary>\n"
    + '- Secret generic\n</details>\n- Tray polish';
  assert.deepEqual(briefNotes(detailsOther, 'Android'), [],
    'generic details content never leaks out of an other-platform parent');
  assert.deepEqual(briefNotes(detailsOther, 'Windows'),
    ['Secret generic', 'Tray polish'], 'parent resumes after </details>');
  assert.deepEqual(briefNotes(
    '## Android\n<details><summary>Download</summary>\n- Secret generic\n</details>\n- Gesture polish',
    'Android'), ['Gesture polish'], 'skipped details child eats neither leak nor parent');
  assert.deepEqual(briefNotes(
    '<details><summary>Windows</summary>\n- Tray polish\n</details>\n- Faster sync',
    'Android'), ['Faster sync'], 'generic parent resumes after other-platform details');
  assert.deepEqual(briefNotes(
    '<details><summary>Windows</summary>\n<details><summary>Download</summary>\n'
    + '- Secret generic\n</details>\n- Tray polish\n</details>\n- Faster sync',
    'Windows'), ['Tray polish', 'Faster sync'], 'nested details restore in order');
  assert.deepEqual(briefNotes(
    '<h2>Windows</h2>\n- Tray polish\n<h2>What\'s new</h2>\n- Faster sync', 'Android'),
    ['Faster sync'], 'HTML headings carry their level');
  // Bare other-platform headings/labels scope their lines on Android.
  for (const form of ['On Windows', 'Windows app', 'Windows 11', 'Win11',
      'On the Windows app', 'Windows app:', 'On Windows:']) {
    const body = `${form}\n- Tray polish\n## What changed\n- Faster sync`;
    assert.deepEqual(briefNotes(body, 'Android'), ['Faster sync'], form);
    assert.deepEqual(briefNotes(body, 'Windows'), ['Tray polish', 'Faster sync'], form);
  }
  assert.deepEqual(briefNotes('On the Android app\n- Gesture polish', 'Android'),
    ['Gesture polish']);
  assert.deepEqual(briefNotes('- iPhone: gesture polish\n- Faster sync', 'Android'),
    ['Faster sync'], 'iPhone label is iOS, never Android');
  assert.deepEqual(briefNotes('- iPhone: gesture polish\n- Faster sync', 'iOS'),
    ['gesture polish', 'Faster sync']);
  assert.deepEqual(briefNotes('- Win11: tray polish\n- Faster sync', 'Android'),
    ['Faster sync'], 'Win11 label is Windows, never Android');
  assert.deepEqual(briefNotes('- Win11: tray polish\n- Faster sync', 'Windows'),
    ['tray polish', 'Faster sync']);
  assert.deepEqual(briefNotes('- Windows app: tray polish\n- Faster sync', 'Windows'),
    ['tray polish', 'Faster sync'], 'multiword label stripped for its platform');
  assert.deepEqual(briefNotes(
    '## iPhone\n- Gesture polish\n## Win11\n- Tray polish\n## What changed\n- Faster sync',
    'Android'), ['Faster sync'], 'iPhone/Win11 headings are other-platform sections');
  // Encoded/nested markup can never reach a bullet as HTML.
  const marked = briefNotes(
    '- &lt;script&gt;alert(1)&lt;/script&gt; Faster sync\n- <<iframe>src=x> Clearer popup',
    'Windows');
  assert.ok(marked.every(b => !/[<>]/.test(b)), JSON.stringify(marked));
});

test("what's new round 13: headings nest under summary, Win 11 labels scoped", () => {
  // A heading inside <details> nests under the summary section, whatever
  // its form: it can never evict a Download/Windows summary and leak.
  for (const inner of ["**What's new**", "## What's new", "**Windows**",
      "<h2>What's new</h2>", "What's new:"]) {
    const body = `<details><summary>Download</summary>\n${inner}\n`
      + '- Secret generic\n</details>\n- Faster sync';
    assert.deepEqual(briefNotes(body, 'Android'), ['Faster sync'], inner);
    assert.deepEqual(briefNotes(body, 'Windows'), ['Faster sync'], inner);
  }
  const winSummary = "<details><summary>Windows</summary>\n**What's new**\n"
    + '- Secret generic\n</details>\n- Faster sync';
  assert.deepEqual(briefNotes(winSummary, 'Android'), ['Faster sync'],
    'Windows summary holds on Android');
  assert.deepEqual(briefNotes(winSummary, 'Windows'),
    ['Secret generic', 'Faster sync'], 'own summary section still shows');
  const nested = '## Windows\n<details><summary>Download</summary>\n'
    + "**What's new**\n- Secret generic\n</details>\n- Tray polish";
  assert.deepEqual(briefNotes(nested, 'Windows'), ['Tray polish'],
    'details Download under ## Windows: no leak, parent restored');
  assert.deepEqual(briefNotes(nested, 'Android'), []);
  assert.deepEqual(briefNotes(
    "**Download**\n<details><summary>What's new</summary>\n- Secret generic\n"
    + "</details>\n**What's new**\n- Faster sync", 'Windows'),
    ['Faster sync'], 'summary nests under its parent; peer bold outside escapes');
  assert.deepEqual(briefNotes(
    "**Download**\n- Get the file\n**What's new**\n- Faster sync", 'Android'),
    ['Faster sync'], 'peer-bold escape outside details preserved');
  assert.deepEqual(briefNotes(
    "<details><summary>What's new</summary>\n**Windows**\n- Tray polish\n"
    + '**Android**\n- Gesture polish\n</details>\n- Faster sync', 'Android'),
    ['Gesture polish', 'Faster sync'],
    'peer platform headings inside details still scope each other');
  // Versioned Windows labels are Windows lines: dropped on Android,
  // label stripped on Windows, however spelled.
  for (const label of ['Win 11', 'Win 10', 'Win-11', 'Win-10',
      'Windows 11', 'Windows 10', 'Win 11 app']) {
    const body = `- ${label}: tray polish\n- Faster sync`;
    assert.deepEqual(briefNotes(body, 'Android'), ['Faster sync'], label);
    assert.deepEqual(briefNotes(body, 'Windows'),
      ['tray polish', 'Faster sync'], label);
  }
  for (const head of ['Win 11', 'Win-11', '## Win 11', '## Win-11']) {
    const body = `${head}\n- Tray polish\n## What changed\n- Faster sync`;
    assert.deepEqual(briefNotes(body, 'Android'), ['Faster sync'], head);
    assert.deepEqual(briefNotes(body, 'Windows'),
      ['Tray polish', 'Faster sync'], head);
  }
  assert.deepEqual(briefNotes('- Win-11 tray polish\n- Faster sync', 'Android'),
    ['Faster sync'], 'unlabelled Win-11 line is still a Windows line');
  assert.deepEqual(briefNotes('- Win back your mornings\n- Faster sync', 'Android'),
    ['Win back your mornings', 'Faster sync'], 'bare win stays an ordinary word');
});

test("what's new round 14: structural heading in closed details never evicts summary+parent", () => {
  // Exact re-review probe, both platforms.
  const exact = "## Windows\n<details><summary>Download</summary>\n## What's new\n"
    + '- Secret generic\n</details>\n- Tray polish';
  assert.deepEqual(briefNotes(exact, 'Android'), []);
  assert.deepEqual(briefNotes(exact, 'Windows'), ['Tray polish']);
  // Full matrix: parent x summary x inner heading form. A heading inside
  // a details that actually closes nests under the summary at any
  // structural level; the parent bullet resumes after the close.
  const inners: [string, string][] = [
    ["# What's new", 'generic'], ["## What's new", 'generic'],
    ["### What's new", 'generic'], ["<h1>What's new</h1>", 'generic'],
    ["<h2>What's new</h2>", 'generic'], ["<h3>What's new</h3>", 'generic'],
    ["**What's new**", 'generic'], ["What's new:", 'generic'],
    ["What's new\n---", 'generic'],
    ['## Windows', 'windows'], ['# Windows', 'windows'],
    ['<h2>Windows</h2>', 'windows'], ['**Windows**', 'windows'],
    ['## Android', 'android'], ['<h2>Android</h2>', 'android'],
    ['## Download', 'download'], ['<h2>Download</h2>', 'download'],
    ['**Download**', 'download'],
  ];
  for (const parent of ['## Windows', '## Download', '']) {
    for (const summary of ['Download', 'Windows', "What's new"]) {
      for (const [inner, kind] of inners) {
        const body = [parent, `<details><summary>${summary}</summary>`, inner,
          '- Secret generic', '</details>', '- Tray polish']
          .filter(Boolean).join('\n');
        const skip = parent === '## Download' || summary === 'Download';
        const secretAndroid = !skip && kind !== 'download'
          && (kind === 'android'
            || !(parent === '## Windows' || summary === 'Windows' || kind === 'windows'));
        const secretWindows = !skip && kind !== 'download' && kind !== 'android';
        const label = `${parent || 'none'} | ${summary} | ${inner}`;
        assert.deepEqual(briefNotes(body, 'Android'),
          [...(secretAndroid ? ['Secret generic'] : []),
           ...(parent === '' ? ['Tray polish'] : [])], label);
        assert.deepEqual(briefNotes(body, 'Windows'),
          [...(secretWindows ? ['Secret generic'] : []),
           ...(parent === '## Download' ? [] : ['Tray polish'])], label);
      }
    }
  }
  // Opposite: an unclosed details must not eat the next genuine section.
  for (const head of ["## What's new", "# What's new", "<h2>What's new</h2>"]) {
    const body = `<details><summary>Download</summary>\n${head}\n- Faster sync`;
    assert.deepEqual(briefNotes(body, 'Android'), ['Faster sync'], head);
    assert.deepEqual(briefNotes(body, 'Windows'), ['Faster sync'], head);
  }
  assert.deepEqual(briefNotes(
    "<details><summary>Download</summary>\n- Secret generic\n## What's new\n- Faster sync",
    'Windows'), ['Faster sync'], 'secret before the exit heading stays skipped');
  assert.deepEqual(briefNotes(
    "## Download\n<details><summary>What's new</summary>\n- Secret generic\n"
    + '## What changed\n- Faster sync', 'Android'), ['Faster sync'],
    'round 12 sibling exit from unclosed details preserved');
  assert.deepEqual(briefNotes(
    "<details><summary>Download</summary>\n### What's new\n- Secret generic\n"
    + '## What changed\n- Faster sync', 'Windows'), ['Faster sync'],
    'deeper heading nests under an unclosed summary, peer heading exits');
  assert.deepEqual(briefNotes(
    "## Windows\n<details><summary>Download</summary>\n### What's new\n- Secret generic",
    'Windows'), [], 'child heading of the parent still nests in unclosed details');
  // Same-line order: summary before an HTML heading scopes it; a close
  // before a heading makes that heading genuinely outside.
  assert.deepEqual(briefNotes(
    "## Windows\n<details><summary>Download</summary><h2>What's new</h2>\n"
    + '- Secret generic\n</details>\n- Tray polish', 'Windows'), ['Tray polish']);
  assert.deepEqual(briefNotes(
    "## Windows\n<details><summary>Download</summary>\n</details><h2>What's new</h2>\n"
    + '- Faster sync', 'Android'), ['Faster sync'],
    'heading after the close on the same line is outside');
  assert.deepEqual(briefNotes(
    "## Windows\n<details><h2>What's new</h2><summary>Download</summary>\n"
    + '- Secret generic\n</details>\n- Tray polish', 'Windows'), ['Tray polish']);
  assert.deepEqual(briefNotes(
    "## Windows\n<details>\n<summary>\nDownload\n</summary>\n## What's new\n"
    + '- Secret generic\n</details>\n- Tray polish', 'Windows'), ['Tray polish'],
    'summary words on their own line still set the floor');
  // One close matches the inner details; the unclosed outer still exits
  // on the next structural sibling, parent bullet restored in between.
  const oneClose = '## Windows\n<details><summary>Windows</summary>\n'
    + "<details><summary>Download</summary>\n## What's new\n- Secret generic\n</details>\n"
    + '- Tray polish\n## What changed\n- Faster sync';
  assert.deepEqual(briefNotes(oneClose, 'Android'), ['Faster sync']);
  assert.deepEqual(briefNotes(oneClose, 'Windows'), ['Tray polish', 'Faster sync']);
  assert.deepEqual(briefNotes(
    '<!-- <details> -->\n## What\'s new\n- Faster sync', 'Windows'),
    ['Faster sync'], 'a details mention in a comment opens no scope');
  // Nested comment markers: one strip pass would re-form "<!--" around
  // the details tag / secret, so stripping repeats to a fixpoint.
  assert.deepEqual(briefNotes(
    '<<!-- -->!-- <details> -->\n## What\'s new\n- Faster sync', 'Windows'),
    ['Faster sync'], 're-formed comment still opens no details scope');
  assert.deepEqual(briefNotes(
    "## What's new\n- Faster <<!-- -->!-- secret --> sync", 'Windows'),
    ['Faster sync'], 're-formed comment body never reaches a bullet');
});
