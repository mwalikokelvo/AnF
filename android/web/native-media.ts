import {h} from '../../windows/src/views/dom';
import {durationText} from '../../windows/src/workspace/audio-data';
import type {AudioTrack} from '../../windows/src/workspace/audio-library';
type State={title:string;position:number;duration:number;playing:boolean;count:number;error:boolean;ended?:boolean};
const pending=new Map<string,{resolve:(s:any)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>();let sequence=0;
declare global{interface Window{coucouMediaResult:(id:string,value:string,error:string)=>void;}}
window.coucouMediaResult=(id,value,error)=>{const p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timer);if(error)p.reject(Error(error));else try{p.resolve(JSON.parse(value));}catch{p.reject(Error('Invalid native audio response.'));}};
function call<T>(operation:string,data:unknown={}):Promise<T>{const native=window.AnFAndroid;if(!native?.mediaRequest)return Promise.reject(Error('Native playback needs the updated Android app.'));const id=String(++sequence);return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('Native audio did not respond.'));},60000);pending.set(id,{resolve,reject,timer});try{native.mediaRequest!(id,operation,JSON.stringify(data));}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}});}
function extension(t:AudioTrack){const ext=t.name.split('.').at(-1)?.toLowerCase()||'';if(!['mp3','m4a','aac','wav','flac','ogg','opus','wma','aif','aiff','amr','alac'].includes(ext))throw Error('Native playback cannot identify '+t.name);return ext;}
async function importTrack(track:AudioTrack,cancelled:()=>boolean){
 if(track.blob.size>16_000_000)throw Error('Background playback currently accepts files up to 16 MB: '+track.title);
 const bytes=new Uint8Array(await track.blob.arrayBuffer()),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const begin=await call<{existing:boolean}>('import_begin',{track:track.id,ext:extension(track),size:bytes.length,sha256});if(begin.existing)return;
 try{for(let offset=0;offset<bytes.length;offset+=524288){if(cancelled())throw Error('Audio transfer cancelled.');const chunk=bytes.subarray(offset,offset+524288);let text='';for(let i=0;i<chunk.length;i+=8192)text+=String.fromCharCode(...chunk.subarray(i,i+8192));await call('import_chunk',{track:track.id,base64:btoa(text)});}await call('import_finish',{track:track.id});}catch(e){await call('import_abort',{track:track.id}).catch(()=>{});throw e;}
}
export function nativeMediaPanel(getTracks:()=>AudioTrack[],repeat:()=>string,stopBrowser:()=>void|Promise<void>,notify:(s:string)=>void){
 const root=h('details'),message=h('p',{role:'status'}),title=h('span',{class:'audio-dock-title'}),time=h('span',{class:'audio-dock-time'}),dock=h('aside',{class:'audio-dock',hidden:true,'aria-label':'Android background player'});
 let state:State={title:'',position:0,duration:0,playing:false,count:0,error:false},busy=false,cancelled=false,active=false,polling=false,generation=0,suspending=false;
 const report=(s:string)=>{message.textContent=s;notify(s);};
 function render(){dock.hidden=!active||!state.count;title.textContent=state.title;time.textContent=durationText(state.position/1000)+' / '+durationText(state.duration/1000);toggle.textContent=state.playing?'Pause':'Play';if(!dock.hidden)document.body.classList.add('has-audio-dock');}
 async function command(op:string,data:unknown={}){const requested=++generation;try{if(['play','queue','previous','next'].includes(op))await stopBrowser();const next=await call<State>(op,data);if(requested===generation){state=next;render();}}catch(e){report(String(e));throw e;}}
 const button=(text:string,op:string)=>h('button',{text,onclick:()=>void command(op).catch(()=>{})}),toggle=h('button',{text:'Play',onclick:()=>{active=true;void command(state.playing?'pause':'play').catch(()=>{});}});
 const start=h('button',{text:'Play queue in background',onclick:()=>void (async()=>{if(busy)return;busy=true;cancelled=false;start.disabled=true;cancel.disabled=false;try{const tracks=getTracks();if(!tracks.length)throw Error('Add audio tracks first.');for(let i=0;i<tracks.length;i++){if(cancelled)throw Error('Audio transfer cancelled.');report('Preparing native playback · '+(i+1)+' / '+tracks.length);await importTrack(tracks[i],()=>cancelled);}if(cancelled)throw Error('Audio transfer cancelled.');active=true;await command('queue',{items:tracks.map(t=>({track:t.id,ext:extension(t),title:t.title,artist:t.artist,album:t.album||''})),repeat:repeat()});report(state.error?'This device cannot decode the selected audio.':'Native queue ready. Playback can continue while reading, writing or locking the screen.');}catch(e){report(String(e).replace(/^Error: /,''));}finally{busy=false;start.disabled=false;cancel.disabled=true;}})()});
 const cancel=h('button',{text:'Cancel transfer',disabled:true,onclick:()=>{cancelled=true;}});
 root.append(h('summary',{text:'Android background playback'}),h('p',{text:'Prepare this queue for the native Android player and lock-screen controls. Native copies remain on this device, unencrypted and outside conversation backups/sync. 16 MB per track, 100 tracks / 384 MB total. Formats depend on the installed native decoders.'}),start,cancel,h('button',{text:'Clear background copies',onclick:()=>{if(busy)return;if(confirm('Stop native playback and remove its cached copies? Your Audio library and original files will remain.')){active=false;void command('clear').then(()=>report('Background copies cleared. Your Audio library is unchanged.')).catch(()=>{});}}}),message);
 dock.append(title,button('Previous','previous'),toggle,button('Next','next'),time,button('Stop','stop'));document.body.append(dock);
 const timer=setInterval(()=>{if(document.hidden||polling||busy||suspending)return;polling=true;const requested=generation;void call<State>('status').then(async s=>{if(requested!==generation||suspending)return;state=s;if(s.playing&&!active){try{await stopBrowser();}catch(e){report(String(e));await command('pause');return;}if(requested!==generation||suspending)return;active=true;}render();}).catch(()=>{}).finally(()=>polling=false);},1000);
 window.addEventListener('pagehide',()=>clearInterval(timer));
 return{root,suspend:async()=>{active=false;suspending=true;try{await command('pause');}finally{suspending=false;render();}}};
}

export type PhoneTrack={id:number;title:string;artist:string;album:string;duration:number};
export function searchPhoneTracks(items:PhoneTrack[],query:string):PhoneTrack[]{
 // Every word must match somewhere in title/artist/album, in any order
 // ("hello adele" finds Adele - Hello), accents ignored.
 const fold=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const words=fold(query).split(/\s+/).filter(Boolean);if(!words.length)return items;
 return items.filter(t=>{const hay=fold(t.title+' '+t.artist+' '+t.album);return words.every(w=>hay.includes(w));});
}
/** Phone library (MediaStore) in the Music Hub: scan, search, queue and
 * background playback through the same native player as Audio Studio.
 * No tracks are invented: an empty scan says so, and streaming stays
 * labelled unavailable where its host is absent. */
export function phoneMusicPanel(stopBrowser:()=>void|Promise<void>,notify:(s:string)=>void){
 const root=h('section',{class:'phone-music','aria-label':'Music on this phone'});
 const message=h('p',{role:'status',class:'muted',text:'Songs already on this phone play offline and in the background. Tap Scan to list them.'});
 const search=h('input',{type:'search',placeholder:'Search phone music by title, artist or album','aria-label':'Search phone music'}) as HTMLInputElement;
 const list=h('div',{class:'phone-music-list'});
 const now=h('p',{class:'phone-music-now',text:'Nothing playing from phone music yet.'});
 const seek=h('input',{type:'range',min:'0',max:'1000',value:'0','aria-label':'Seek in current track'}) as HTMLInputElement;
 const time=h('span',{class:'audio-dock-time',text:'0:00 / 0:00'});
 let items:PhoneTrack[]=[],state:State={title:'',position:0,duration:0,playing:false,count:0,error:false},active=false,polling=false,seeking=false;
 const report=(s:string)=>{message.textContent=s;notify(s);};
 function renderControls(){toggle.textContent=state.playing?'Pause':'Play';now.textContent=state.count?('Now: '+(state.title||'Phone music')):'Nothing playing from phone music yet.';time.textContent=durationText(state.position/1000)+' / '+durationText(state.duration/1000);if(!seeking)seek.value=state.duration?String(Math.round(state.position/state.duration*1000)):'0';}
 async function command(op:string,data:unknown={}){if(['play','queue_phone','previous','next'].includes(op))await stopBrowser();state=await call<State>(op,data);active=true;renderControls();}
 const toggle=h('button',{text:'Play',onclick:()=>void command(state.playing?'pause':'play').catch(e=>report(String(e).replace(/^Error: /,'')))});
 const controls=h('div',{class:'row'},h('button',{text:'Previous',onclick:()=>void command('previous').catch(e=>report(String(e).replace(/^Error: /,'')))}),toggle,h('button',{text:'Next',onclick:()=>void command('next').catch(e=>report(String(e).replace(/^Error: /,'')))}),time);
 seek.addEventListener('input',()=>{seeking=true;});
 seek.addEventListener('change',()=>{seeking=false;if(state.duration)void command('seek',{position:Math.round(Number(seek.value)/1000*state.duration)}).catch(e=>report(String(e).replace(/^Error: /,'')));});
 function renderList(){
  const shown=searchPhoneTracks(items,search.value||'');
  list.replaceChildren(...(shown.length?shown.slice(0,200).map(track=>h('button',{type:'button',class:'phone-music-track',text:track.title+(track.artist?' — '+track.artist:'')+(track.duration?' · '+durationText(track.duration/1000):''),onclick:()=>void (async()=>{try{const at=shown.indexOf(track);const from=Math.max(0,Math.min(at,shown.length-100));const queue=shown.slice(from,from+100);await command('queue_phone',{items:queue,index:at-from});report(state.error?'This phone cannot decode that track.':state.playing?'Playing '+track.title+' — queue of '+queue.length+', background and lock-screen controls on.':'Queued '+track.title+' — queue of '+queue.length+'; press Play if it does not start.');}catch(e){report(String(e).replace(/^Error: /,''));}})()})):[h('p',{class:'muted',text:items.length?'No phone tracks match that search.':'No phone music listed yet. Scan, or import audio files into the library above.'})]));
 }
 search.addEventListener('input',renderList);
 const scan=h('button',{text:'Scan phone music',onclick:()=>void (async()=>{try{let result=await call<{permission:boolean;items:PhoneTrack[];truncated?:boolean}>('library_list');if(!result.permission){await call('library_permission');report('Allow music access, then tap Scan again.');return;}items=result.items||[];renderList();report(items.length?'Found '+items.length+' song'+(items.length===1?'':'s')+' on this phone'+(result.truncated?' (first 1,000 listed; search narrows this list, not the whole phone)':'')+'. Tap one to play; the list becomes the queue.':'No songs found on this phone. Import audio files into the library above instead.');}catch(e){report(String(e).replace(/^Error: /,''));}})()});
 root.append(h('h3',{text:'Music on this phone'}),message,h('div',{class:'row'},scan,search),list,now,controls,seek);
 // Poll while active, not only while playing: lock-screen pause/resume must show here.
 const timer=setInterval(()=>{if(!active||document.hidden||polling)return; polling=true; void call<State>('status').then(s=>{state=s;renderControls();}).catch(()=>{}).finally(()=>polling=false);},1000);
 window.addEventListener('pagehide',()=>clearInterval(timer));
 renderList();renderControls();
 return{root};
}
