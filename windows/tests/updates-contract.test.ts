import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatSize, installDetail, installGuidance, previousVersion, updateMessage, type UpdateInfo } from '../src/workspace/updates';

const base: UpdateInfo = {
  current: '0.1.66', latest: '0.1.67', url: 'https://github.com/mwalikokelvo/AnF/releases/tag/v0.1.67',
  newer: true, ahead: false, platform: 'Windows', previous_url: 'https://github.com/mwalikokelvo/AnF/releases/tag/v0.1.66',
  published_at: '2026-12-22T10:00:00Z', notes: 'What changed.',
  asset: { name: 'AnF-Windows-0.1.67-setup.exe', size: 99_757_037, digest: 'a'.repeat(64), url: 'https://github.com/mwalikokelvo/AnF/releases/download/v0.1.67/AnF-Windows-0.1.67-setup.exe' },
};

test('the size on the download button is the size a data plan feels', () => {
  assert.equal(formatSize(99_757_037), '100 MB'); // the real v0.1.66 installer
  assert.equal(formatSize(14_283_741), '14 MB');
  assert.equal(formatSize(1_816_633_831), '1.8 GB');
  assert.equal(formatSize(94), '1 KB');
});

test('ahead of the latest is named, never called the latest published version', () => {
  const ahead = updateMessage({ ...base, current: '0.1.67', latest: '0.1.66', newer: false, ahead: true, asset: null });
  assert.match(ahead, /You have 0\.1\.67; the latest published release is 0\.1\.66/);
  assert.match(updateMessage({ ...base, latest: '0.1.66', newer: false, asset: null }), /latest published version/);
  assert.match(updateMessage({ ...base, latest: null, newer: false, asset: null }), /No release has been published yet/);
});

test('copy is correct for the system asking, and no-file says why in-app', () => {
  assert.match(updateMessage(base), /available for Windows/);
  const linux = updateMessage({ ...base, platform: 'Linux', asset: null });
  assert.match(linux, /No verified file for this Linux machine yet/);
  assert.doesNotMatch(linux, /browser|download page/i);
  assert.doesNotMatch(linux, /Windows release/);
  assert.match(installGuidance('Windows'), /tray menu.*do not uninstall first/s);
  assert.match(installGuidance('Linux'), /AppImage/);
  assert.doesNotMatch(installGuidance('Linux'), /SmartScreen|tray/);
  // A hash proves the download, not the publisher. Never "safe".
  assert.match(installGuidance('Windows'), /does not know the publisher; the download was checked/);
});

test('checking is automatic; downloading and opening stay explicit taps', () => {
  const panel = readFileSync(new URL('../src/workspace/updates.ts', import.meta.url), 'utf8');
  const rust = readFileSync(new URL('../src-tauri/src/updates.rs', import.meta.url), 'utf8');
  assert.match(panel, /Download \$\{info\.latest\} \(\$\{formatSize\(info\.asset\.size\)\}\)/);
  for (const command of ['update_check', 'update_download', 'update_open_installer']) {
    assert.match(panel, new RegExp(`invoke[^;]*'${command}'`), command);
  }
  assert.doesNotMatch(panel, /setInterval/);
  assert.match(panel, /startDesktopUpdatePopup/);
  assert.match(panel, /checks GitHub on launch, on close and every 6 hours/);
  assert.doesNotMatch(rust, /windows-v\{|strip_prefix\("windows-/);
  assert.match(rust, /docs\/UPDATE-CONTRACT\.md/);
  // Never rerouted out of the app to fetch an update.
  assert.doesNotMatch(panel, /open_url|download page|Previous release page/i);
});

test('decluttered detail is folded, previous version is text only', () => {
  assert.match(installDetail('Windows'), /SmartScreen.*unsigned.*SHA-256/s);
  assert.match(installDetail('Linux'), /SHA-256/);
  assert.equal(previousVersion(base.previous_url), '0.1.66');
  assert.equal(previousVersion('https://evil.example/releases/tag/v0.1.66'), null);
  assert.equal(previousVersion(null), null);
  const panel = readFileSync(new URL('../src/workspace/updates.ts', import.meta.url), 'utf8');
  assert.match(panel, /text:'Cancel download'/);
  assert.match(panel, /download\.disabled=true;download\.hidden=false/, 'no-asset Download disabled and honest');
  assert.match(panel, /claimUpdateDownload\(\)/, 'panel and popup share one download slot');
  assert.match(panel, /bar\.set\(0,asset\.size\)/, 'progress panel yields at once');
  assert.match(panel, /Saved to:/, 'path restored in folded details');
  assert.doesNotMatch(panel, /open_url|download page|Previous release page/i);
});
