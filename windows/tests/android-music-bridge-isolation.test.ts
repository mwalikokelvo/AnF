import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';

const root=new URL('../../',import.meta.url);
const java=readFileSync(new URL('android/java/com/coucou/workspace/MainActivity.java',root),'utf8');
const html=readFileSync(new URL('android/web/index.html',root),'utf8');
const hub=readFileSync(new URL('windows/src/workspace/music-hub.ts',root),'utf8');
const lane=readFileSync(new URL('windows/src/workspace/youtube-lane.ts',root),'utf8');

test('bridge-bearing Android view denies external documents and frames while preserving catalogue resources',()=>{
 assert.match(java,/shouldOverrideUrlLoading\(WebView w,WebResourceRequest r\)\{return !r\.isForMainFrame\(\)\|\|!isLocalOrigin\(r.getUrl\(\)\);\}/);
 const local=java.slice(java.indexOf('private static boolean isLocalOrigin'),java.indexOf('private static boolean allowedMusicHost'));
 assert.match(local,/"https".equals\(u.getScheme\(\)\)/);
 assert.match(local,/"coucou.local".equals\(u.getEncodedAuthority\(\)\)\|\|"coucou.local:443".equals\(u.getEncodedAuthority\(\)\)/);
 const intercept=java.slice(java.indexOf('shouldInterceptRequest'),java.indexOf('web.setWebChromeClient'));
 assert.ok(intercept.indexOf('if(r.isForMainFrame())return blocked()')>0);
 assert.ok(intercept.indexOf('if(r.isForMainFrame())return blocked()')<intercept.indexOf('allowedMusicHost'));
 assert.match(intercept,/"GET".equals\(r.getMethod\(\)\)\|\|"HEAD".equals\(r.getMethod\(\)\)/);
 const hosts=java.slice(java.indexOf('private static boolean allowedMusicHost'),java.indexOf('private WebResourceResponse blocked'));
 assert.doesNotMatch(hosts,/youtube-nocookie/);
 for(const host of ['itunes.apple.com','mzstatic.com','archive.org','audius.co','ytimg.com','lrclib.net'])assert.ok(hosts.includes('"'+host+'"'));
 assert.match(html,/frame-src 'none'/);
 assert.match(html,/script-src 'self'/);
 assert.match(html,/connect-src[^;]+https:\/\/itunes\.apple\.com/);
 assert.match(html,/media-src[^;]+https:\/\/archive\.org/);
 assert.match(html,/img-src[^;]+https:\/\/\*\.mzstatic\.com/);
});

test('Android unsupported-video gate executes before select side effects and keeps desktop and audio unaffected',async()=>{
 // Extract the actual small pure policy and start of select; imports in the
 // large hub would otherwise load the real player. No DOM or network needed.
 const helpers=hub.slice(hub.indexOf('const ANDROID_VIDEO_UNAVAILABLE='),hub.indexOf('export function createMusicHub'));
 assert.ok(helpers.includes('androidVideoUnavailable'));
 const start=hub.indexOf(' async function select(');
 const early=hub.slice(start,hub.indexOf('  // A direct track change',start))+'\n return true;\n}';
 const extract=(name:string)=>{
  const start=lane.indexOf('export function '+name+'(');
  assert.ok(start>=0);
  return lane.slice(start,lane.indexOf('\n}',start)+2).replace('export function','function');
 };
 // Actual URL classifiers; use a narrow fake ID resolver seam rather than
 // initializing unrelated title lookup and playback modules.
 const source=stripTypeScriptTypes(extract('isYouTubeEmbedUrl')+'\n'+extract('isExtractedYouTubeUrl')+'\n'+helpers+'\n'+early.replace('track:AudioTrack','track:any'));
 const reports:string[]=[];
 const fake={window:{AnFAndroid:{} as unknown},URL,report:(msg:string)=>reports.push(msg),youTubeVideoIdOf:(t:{id?:string})=>t.id==='stream:yt:fixture'?'fixture':null};
 const run=runInNewContext(source+'\n({select,androidVideoUnavailable})',fake);
 assert.equal(await run.select({id:'synthetic',streamUrl:'https://www.youtube-nocookie.com/embed/fixture'}),false);
 assert.match(reports.at(-1)??'',/unavailable/);
 assert.equal(await run.select({id:'stream:yt:fixture'}),false);
 assert.equal(run.androidVideoUnavailable({streamUrl:'https://archive.org/fixture.mp3'}),false);
 assert.equal(await run.select({id:'phone-local'}),true);
 fake.window.AnFAndroid=undefined;
 assert.equal(run.androidVideoUnavailable({format:'youtube-embed'}),false);
 assert.equal(run.androidVideoUnavailable({streamUrl:'https://www.youtube-nocookie.com/embed/fixture'}),false);
 // Post-resolution guard prevents an unresolved item from reaching current,
 // history, or the iframe creation even if its initial metadata was incomplete.
 assert.match(hub,/track=await ensurePlayable\(track\);[\s\S]*?if\(androidVideoUnavailable\(track\)\)\{report\(ANDROID_VIDEO_UNAVAILABLE\);skipNextFadeIn=false;return false;\}/);
 assert.ok(hub.indexOf('if(androidVideoUnavailable(track))',start)<hub.indexOf('current=track;',start));
});

test('Android autoplay and explicit play leave unsupported candidates out of playback and queue receipts',async()=>{
 const stepStart=hub.indexOf(' async function step(');
 const step=hub.slice(stepStart,hub.indexOf('\n function art(',stepStart));
 const playStart=hub.indexOf(' async function playTrack(');
 const playTrack=hub.slice(playStart,hub.indexOf('\n function markPlaying(',playStart));
 assert.ok(step.trim().endsWith('}'));
 assert.ok(playTrack.trim().endsWith('}'));
 const source=stripTypeScriptTypes(step+'\n'+playTrack);
 const seed={id:'current',title:'Current',artist:'A'};
 const video={id:'video',title:'Video',artist:'A',format:'youtube-embed'};
 const audioTrack={id:'audio',title:'Audio',artist:'B'};
 const lateVideo={id:'late',title:'Late video',artist:'A'};
 function fixture(items:object[],refusedId?:string){
  let pending:Promise<unknown>|undefined;
  const calls:string[]=[],reports:string[]=[];
  let ended=false;
  const noop=()=>{};
  const ctx={
   window:{AnFAndroid:{}},isAndroidHub:()=>true,androidVideoUnavailable:(t:{format?:string})=>t.format==='youtube-embed',
   current:seed,prefs:{autoplay:true,repeat:'off',shuffle:false,originalQueue:['current']},queue:['current'],tracks:items,
   stopFade:noop,abortCrossfade:noop,fadeOutArmed:false,sleepTracksRemaining:null,repeatRemaining:0,
   nextPlayableId:()=>undefined,previousTrack:()=>undefined,skipTrackIds:()=>undefined,isClipOnlyTrack:()=>false,
   localStorage:{},loadHiddenSongs:()=>[],isHidden:()=>false,
   onlineLookupsEnabled:()=>false,shuffled:(ids:string[])=>ids,
   run:(fn:()=>Promise<unknown>)=>{pending=fn();},save:noop,renderQueue:noop,maybePrefetchNext:noop,
   report:(msg:string)=>reports.push(msg),sample:noop,audio:{pause:noop,currentTime:0},navigator:{},
   setPlaybackState:(state:string)=>{ended=state==='ended';},
   select:async (t:typeof seed)=>{calls.push(t.id);if(t.id===refusedId)return false;ctx.current=t;return true;}
  };
  const fn=runInNewContext(source+'\n({step,playTrack})',ctx);
  return {ctx,fn,calls,reports,ended:()=>ended,settle:async()=>{await pending;}};
 }
 const mixed=fixture([seed,video,audioTrack]);
 await mixed.fn.step(1,true);await mixed.settle();
 assert.deepEqual(mixed.calls,['audio']);
 assert.deepEqual(Array.from(mixed.ctx.queue),['current','audio']);
 assert.ok(mixed.reports.every(r=>!r.includes('Video')));
 const only=fixture([seed,video]);
 await only.fn.step(1,true);await only.settle();
 assert.deepEqual(only.calls,[]);
 assert.deepEqual(Array.from(only.ctx.queue),['current']);
 assert.equal(only.ctx.current,seed);
 assert.equal(only.ended(),true);
 assert.deepEqual(only.reports,[]);
 const delayed=fixture([seed,lateVideo],'late');
 await delayed.fn.step(1,true);await delayed.settle();
 assert.deepEqual(delayed.calls,['late']);
 assert.deepEqual(Array.from(delayed.ctx.queue),['current']);
 assert.deepEqual(delayed.reports,[]);
 const manual=fixture([seed,lateVideo],'late');
 assert.equal(await manual.fn.playTrack(lateVideo,[lateVideo]),false);
 assert.deepEqual(Array.from(manual.ctx.queue),['current']);
 assert.deepEqual(Array.from(manual.ctx.prefs.originalQueue),['current']);
 assert.equal(manual.ctx.current,seed);
 assert.deepEqual(manual.reports,[]);
});

test('all new wake methods remain on the one locally fenced Android bridge',()=>{
 const names=['wakeSet','wakeCancel','wakeStatus','wakeOpenExactAlarmSettings','wakeOpenFullScreenSettings','wakeOpenNotificationSettings','wakeOpenBatterySettings'];
 const exposed=[...java.matchAll(/@JavascriptInterface\s+public\s+\w+\s+(wake\w+)\(/g)];
 assert.deepEqual(exposed.map(m=>m[1]),names);
 const bridge=java.indexOf('web.addJavascriptInterface(new LocalActions(),"AnFAndroid")');
 const guard=java.indexOf('web.setWebViewClient(',bridge);
 const load=java.indexOf('web.loadUrl(origin)',guard);
 const actions=java.indexOf('public class LocalActions {',load);
 assert.ok(bridge>=0&&guard>bridge&&load>guard&&actions>load);
 for(const method of exposed)assert.ok(method.index!>actions);
 assert.equal([...java.matchAll(/\.addJavascriptInterface\(/g)].length,1);
 assert.equal([...java.matchAll(/\.loadUrl\(/g)].length,1);
 assert.match(java,/private final String origin="https:\/\/coucou\.local\/";/);
 assert.match(java.slice(guard,load),/return !r\.isForMainFrame\(\)\|\|!isLocalOrigin\(r\.getUrl\(\)\)/);
 assert.match(java.slice(guard,load),/if\(!isLocalOrigin\(u\)\)\{[\s\S]*?if\(r\.isForMainFrame\(\)\)return blocked\(\)/);
 assert.match(html,/frame-src 'none'/);
 assert.match(java,/WakeScheduler\.reschedulePersisted\(this,"resume"\)/);
 assert.match(java,/if\(requestCode==7108&&web!=null&&!closing\)/);
});

test('phone brain methods remain on the one locally fenced token-gated Android bridge',()=>{
 const names=['brainStatus','brainDownload','brainAsk','brainCancel','brainCancelKind','brainDelete','speakQueued'];
 const exposed=[...java.matchAll(/@JavascriptInterface\s+public\s+\w+\s+(brain\w+|speakQueued)\(/g)];
 assert.deepEqual(exposed.map(m=>m[1]),names);
 const bridge=java.indexOf('web.addJavascriptInterface(new LocalActions(),"AnFAndroid")');
 const guard=java.indexOf('web.setWebViewClient(',bridge);
 const load=java.indexOf('web.loadUrl(origin)',guard);
 const actions=java.indexOf('public class LocalActions {',load);
 assert.ok(bridge>=0&&guard>bridge&&load>guard&&actions>load);
 for(const method of exposed)assert.ok(method.index!>actions);
 const callbacks=java.slice(guard,load);
 assert.match(callbacks,/onPageFinished\(WebView w,String url\)\{if\(url!=null&&url\.startsWith\(origin\)\)w\.evaluateJavascript\("window\.__anfBrainToken="\+JSONObject\.quote\(brainToken\),null\);\}/);
 assert.match(callbacks,/return !r\.isForMainFrame\(\)\|\|!isLocalOrigin\(r\.getUrl\(\)\)/);
 assert.match(html,/frame-src 'none'/);
 assert.match(java,/brainTokenOk\(String token\)\{return token!=null&&java\.security\.MessageDigest\.isEqual/);
 for(const method of names.slice(1)){
   const start=java.indexOf('@JavascriptInterface public',exposed.find(m=>m[1]===method)!.index);
   const next=java.indexOf('@JavascriptInterface public',start+1);
   assert.match(java.slice(start,next<0?undefined:next),/brainTokenOk\(token\)/);
 }
 assert.match(java,/if\(!speechReady\|\|!isLocalInstalled\(voice\)\)return false;/);
 assert.match(java,/PhoneBrainRules\.isLocalInstalledVoice\(v\.isNetworkConnectionRequired\(\),v\.getFeatures\(\)\)/);
});
