// Run: node android/test-update-check.mjs (Node with native TypeScript stripping).
// Exercise the production Android check callback and shared release picker with a fake bridge.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const main = read('./web/main.ts');
const activity = read('./java/com/coucou/workspace/MainActivity.java');
assert.match(activity, /if\(!"https"\.equals\(u\.getScheme\(\)\)\|\|!"coucou\.local"\.equals\(u\.getHost\(\)\)\)return blocked\(\);/);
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

function mount(onCheck) {
  const window = {}, opened = [], context = {window, root:{}, androidVersion:'0.1.66',
    setTimeout, clearTimeout, startUpdatePopup:(_root, check)=>{context.check=check;}};
  context.native = {openUpdate:url=>opened.push(url)};
  if(onCheck) context.native.checkUpdate=id=>onCheck(window,id);
  runInNewContext(fixture, context);
  return {check:context.check,opened};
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
assert.equal(offer.offer.actionLabel,'Update now (34 MB)');
assert.deepEqual(good.opened,[]);
const result = await offer.update();
assert.equal(result.next,undefined);
assert.deepEqual(good.opened,[asset]);

for(const raw of ['', 'not JSON', JSON.stringify([{...release,assets:[]}])]){
  const bad = mount((window,id)=>window.anfUpdateResult(id,raw));
  assert.equal(await bad.check(),null);
  assert.deepEqual(bad.opened,[]);
}
assert.equal(await mount(()=>{throw Error('offline fixture');}).check(),null);
assert.equal(await mount().check(),null);
console.log('Android bridge, release picker and tap-only browser handoff checks passed.');
