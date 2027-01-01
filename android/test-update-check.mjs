// Run: node android/test-update-check.mjs (Node with native TypeScript stripping).
// Exercise the production Android check callback and shared release picker with a fake bridge.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('./web/main.ts');
const activity = read('./java/com/coucou/workspace/MainActivity.java');
// Bridge isolation (#540): local origin is https + exact encoded authority
// (stricter than getHost: userinfo/non-443 ports never match), non-local
// main-frame requests are blocked, and navigation override uses the same check.
assert.match(activity, /private static boolean isLocalOrigin\(Uri u\)\{\s*return "https"\.equals\(u\.getScheme\(\)\)&&\("coucou\.local"\.equals\(u\.getEncodedAuthority\(\)\)\|\|"coucou\.local:443"\.equals\(u\.getEncodedAuthority\(\)\)\);\s*\}/);
assert.match(activity, /if\(!isLocalOrigin\(u\)\)\{[\s\S]*?if\(r\.isForMainFrame\(\)\)return blocked\(\);/);
assert.match(activity, /shouldOverrideUrlLoading\(WebView w,WebResourceRequest r\)\{return !r\.isForMainFrame\(\)\|\|!isLocalOrigin\(r\.getUrl\(\)\);/);
assert.match(activity, /@JavascriptInterface public void checkUpdate\(String id\)/);
const start = main.indexOf('let updateCheckSequence=0;');
assert.ok(start >= 0);
const android = main.slice(start);
assert.doesNotMatch(android, /\bfetch\(/);
const picker = read('../windows/src/workspace/update-popup.ts')
  .replace(/^import .*;$/gm, '')
  .replace(/^export /gm, '')
  .split('// ---- The popup itself ----')[0];
const fixture = stripTypeScriptTypes(picker + '\n' + android);
const asset = 'https://github.com/mwalikokelvo/AnF/releases/download/v0.1.80/AnF-Android-0.1.80.apk';
const release = {
  tag_name:'v0.1.80', draft:false, prerelease:true,
  html_url:'https://github.com/mwalikokelvo/AnF/releases/tag/v0.1.80',
  assets:[{name:'AnF-Android-0.1.80.apk', state:'uploaded', browser_download_url:asset,
    size:34000000, digest:'sha256:'+'0'.repeat(64)}],
};

function mount(onCheck, downloadError='') {
  const window = {}, downloads = [], context = {window, root:{}, androidVersion:'0.1.66', androidBuildStamp:'', localStorage:{getItem:()=>null,setItem:()=>{}},
    setTimeout, clearTimeout, startUpdatePopup:(_root, check)=>{context.check=check;},
    // Manual-check panel stubs: the fixture slices main.ts from the update
    // section, so the DOM helpers it uses are provided here.
    h:(_tag,props)=>({textContent:props?.text??'',disabled:false}),
    button:(label,action)=>({textContent:label,disabled:false,onclick:action}),
    panels:new Map([['settings',{append:()=>{}}]]),
    runManualUpdateCheck:async()=> 'none'};
  // In-app download bridge (Dec 28, 2026): no browser route exists.
  context.native = {
    downloadUpdate:(id,url,size,digest)=>{
      downloads.push({id,url,size,digest});
      window.anfUpdateProgress?.('downloading',17000000,34000000);
      window.anfUpdateDownloadResult(id,downloadError);
    },
    cancelUpdateDownload:()=>{},
    installUpdate:()=>'installer',
  };
  if(onCheck) context.native.checkUpdate=id=>onCheck(window,id);
  runInNewContext(fixture, context);
  return {check:context.check,downloads,window};
}

let requestId;
const good = mount((window,id)=>{
  requestId=id;
  window.anfUpdateResult('wrong-id','');
  window.anfUpdateResult(id,JSON.stringify([release]));
});
const offer = await good.check();
assert.match(requestId,/^[0-9]{1,12}$/);
assert.equal(offer.offer.latest,'0.1.80');
assert.equal(offer.offer.actionLabel,'Download now');
assert.deepEqual(good.downloads,[], 'nothing downloads before the tap');
const seen = [];
const result = await offer.update(p=>seen.push(p));
assert.equal(JSON.stringify(seen),JSON.stringify([{phase:'downloading',done:17000000,total:34000000}]), 'progress reaches the popup');
assert.equal(good.downloads.length,1);
assert.equal(good.downloads[0].url,asset);
assert.equal(good.downloads[0].size,'34000000');
assert.equal(good.downloads[0].digest,'0'.repeat(64), 'release SHA-256 handed to native verifier');
assert.match(result.message,/Downloaded in AnF and checked\. Nothing installed yet\./);
assert.equal(result.next.label,'Install update (Android installer)');
assert.match(await result.next.run(),/Android installer opened/);
assert.equal(typeof offer.pause,'function', 'Pause is wired');

// Malformed metadata is a failed check (never a false "latest"); a newer
// release with no verified Android file answers honestly in-app with
// Download disabled — no browser reroute, nothing downloaded.
await assert.rejects(
  ()=>mount((window,id)=>window.anfUpdateResult(id,'not JSON')).check(),
  /Could not check for updates/);
const noFile = mount((window,id)=>window.anfUpdateResult(id,JSON.stringify([{...release,assets:[]}])));
const noFileOffer = await noFile.check();
assert.equal(noFileOffer.offer.latest,'0.1.80');
assert.equal(noFileOffer.offer.downloadable,false);
assert.match(noFileOffer.offer.notice,/no verified Android file yet/);
assert.deepEqual(noFile.downloads,[]);
// Unreachable release list / missing bridge throw, so a manual check can
// answer "could not check" instead of claiming the latest version; the
// automatic check swallows the throw and stays silent.
await assert.rejects(()=>mount((window,id)=>window.anfUpdateResult(id,'')).check(),/release list/);
await assert.rejects(()=>mount(()=>{throw Error('offline fixture');}).check(),/release list/);
await assert.rejects(()=>mount().check(),/installed Android app/);
console.log('Android bridge, release picker and in-app download checks passed.');

// Hostile: a paused native download throws plainly; no install step offered.
const paused = mount((window,id)=>window.anfUpdateResult(id,JSON.stringify([release])),
  'Download paused. What arrived is kept — tap Resume to continue where it stopped.');
const pausedOffer = await paused.check();
await assert.rejects(()=>pausedOffer.update(), /Download paused/);
console.log('android update check: in-app download flow ok');
