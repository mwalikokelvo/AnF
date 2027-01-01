// Dec 28, 2026 permanent download UX: one click and the download starts
// in-app; never reroute the user to Hugging Face or another site to get a
// model/voice/pack/update. Progress, Pause/Resume, size + licence before
// the tap, SHA-256 before activation, honest manual/OS labels where in-app
// is not allowed. These tests read the shipped sources so a reroute cannot
// creep back in quietly.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {downloadSize} from '../src/workspace/download-ui.js';
import {OFFICIAL_PROFILES} from '../src/workspace/local-ai-manager.js';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const ws = (name: string) => read(`../src/workspace/${name}`);
const android = (rel: string) => read(`../../android/${rel}`);

test('size labels a person can agree to before tapping', () => {
  assert.equal(downloadSize(2_912_109_728), '2.91 GB');
  assert.equal(downloadSize(80_688_755), '81 MB');
  assert.equal(downloadSize(500_000), '500 KB');
});

test('every downloadable desktop model carries an in-app licence', () => {
  for (const p of OFFICIAL_PROFILES) {
    assert.ok(p.licence.length > 3, `${p.id} licence`);
    assert.ok(p.sizeBytes > 0);
  }
});

test('desktop model + ears surfaces: in-app, progress, Pause/Resume, no reroute', () => {
  const panel = ws('offline-models.ts');
  assert.match(panel, /Download hearing models/);
  assert.match(panel, /anf_ears_install_models/);
  assert.match(panel, /anf_ears_install_cancel/);
  assert.match(panel, /text:'Pause'/);
  assert.match(panel, /Resume download/);
  assert.match(panel, /Licence: \$\{p\.licence\}/);
  assert.match(panel, /never sent to Hugging Face or a browser/);
  assert.doesNotMatch(panel, /window\.open|open_url|target.*_blank/);
  const firstRun = ws('first-run-setup.ts');
  assert.match(firstRun, /text: 'Pause'/);
  assert.match(firstRun, /Licence: \$\{profile\.licence\}/);
  assert.match(firstRun, /never sent to a browser/);
  // Rust refuses plainly when the disk cannot hold the model, before bytes move.
  const rust = read('../src-tauri/src/model_download/mod.rs');
  assert.match(rust, /Not enough free space: this download still needs/);
});

test('desktop update: progress events, Pause/Resume, verified before installer', () => {
  const updates = ws('updates.ts');
  assert.match(updates, /listen<UpdateProgress>\('update-download'/);
  assert.match(updates, /update_download_cancel/);
  assert.match(updates, /Resume download/);
  assert.match(updates, /No verified file for this machine yet/);
  assert.doesNotMatch(updates, /open_url|download page|in browser/i, 'never a browser reroute');
  assert.match(updates, /Cancel download/);
  assert.doesNotMatch(updates, /no resume yet|Progress is not measured/);
  const rust = read('../src-tauri/src/updates.rs');
  assert.match(rust, /bytes=\{offset\}-/);
  assert.match(rust, /Download paused\. What arrived is kept/);
  assert.match(rust, /Not enough free space: this update still needs/);
  const popup = ws('update-popup.ts');
  assert.match(popup, /text: 'Pause'/);
  assert.match(popup, /Resume update/);
});

test('Android update: in-app APK download, no browser route remains', () => {
  const main = android('web/main.ts');
  assert.doesNotMatch(main, /openUpdate|Download opened in your browser/);
  assert.match(main, /downloadUpdate!\(id,pick\.assetUrl,String\(pick\.sizeBytes\),pick\.digest\)/);
  assert.match(main, /Install update \(Android installer\)/);
  const activity = android('java/com/coucou/workspace/MainActivity.java');
  assert.doesNotMatch(activity, /openUpdate|Install a browser to download the update/);
  assert.match(activity, /downloadUpdate\(String id,String url,String size,String digest\)/);
  assert.match(activity, /canRequestPackageInstalls/);
  const downloader = android('java/com/coucou/workspace/UpdateDownloader.java');
  assert.match(downloader, /Range/);
  assert.match(downloader, /Not enough free space/);
  assert.match(downloader, /did not match the release SHA-256/);
  const manifest = android('AndroidManifest.xml');
  assert.match(manifest, /REQUEST_INSTALL_PACKAGES/);
  assert.match(manifest, /ApkProvider/);
});

test('Android phone brain: size + licence before tap, Pause, progress bar', () => {
  const main = android('web/main.ts');
  assert.match(main, /Download model \('\+selected\.sizeLabel\+'\)/);
  assert.match(main, /Licence: '\+\(selected\.licence/);
  assert.match(main, /never sent to Hugging Face or a browser/);
  assert.match(main, /'Pause \/ stop'/);
  assert.match(main, /brainBar\.value=percent/);
});

test('OPDS + catalog + addons: download in-app or honest manual label', () => {
  const opds = ws('opds-panel.ts');
  assert.match(opds, /Download book in AnF/);
  assert.match(opds, /Open link \(manual, in browser\)/);
  assert.doesNotMatch(opds, /EPUB link opened in your browser\. Download the file from there/);
  const catalog = ws('apps-catalog.ts');
  assert.match(catalog, /Get it \(manual, in browser\)/);
  assert.match(catalog, /AnF does not install third-party apps/);
  const addons = ws('addons-core.ts');
  assert.match(addons, /Install in AnF/);
  assert.match(addons, /companion apps are not downloaded or installed by AnF/);
});
