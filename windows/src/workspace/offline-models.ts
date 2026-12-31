// Settings > Offline models. One tap downloads in-app (user, Dec 28, 2026):
// progress bar, Pause keeps the partial, Resume continues it, size and
// licence are shown before the tap, and a model shows "Ready" only after
// Rust verified its pinned SHA-256. Nothing reroutes to Hugging Face or a
// browser; the source host is named in words only.
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {h} from '../views/dom';
import {modelClaimPanel} from './model-claim-panel';
import {downloadBar,downloadSize} from './download-ui';
import {createLocalAiManager,describeInstall,OFFICIAL_PROFILES,type DownloadEvent,type ModelStatus} from './local-ai-manager';

/** Ears pack (wake word + transcription): 7 pinned files, verified the same way. */
export const EARS_PACK_BYTES=1_807_522+4_599_656+759_829+86_629+71_083_163+2_092_621+259_335;
export const EARS_PACK_LICENCE='MIT (Silero VAD) · Apache-2.0 (sherpa-onnx wake/transcription models)';

function earsRow(){
 const state=h('p',{role:'status',class:'hint',text:'Not checked yet.'});
 const bar=downloadBar('Hearing models download progress');
 const start=h('button',{type:'button','data-keep-enabled':true,class:'primary',
  text:`Download hearing models (${downloadSize(EARS_PACK_BYTES)})`}) as HTMLButtonElement;
 const pause=h('button',{type:'button','data-keep-enabled':true,text:'Pause',hidden:true}) as HTMLButtonElement;
 let busy=false,installed=false,failed=false;
 const render=()=>{
  start.disabled=busy||installed;
  start.textContent=installed?'Hearing models ready':busy?'Downloading…':failed?'Resume download':`Download hearing models (${downloadSize(EARS_PACK_BYTES)})`;
  pause.hidden=!busy;
 };
 start.onclick=async()=>{
  busy=true;failed=false;render();
  state.textContent='Downloading in AnF… Pause keeps what arrived; Resume continues it.';
  const unlisten=await listen<{phase:string;done:number;total:number}>('kevo-ears-download-progress',e=>{
   bar.set(e.payload.done,e.payload.total);
   const pct=e.payload.total>0?Math.floor(e.payload.done/e.payload.total*100):0;
   state.textContent=e.payload.phase==='verifying'?`Verifying SHA-256 (${pct}%)…`:`Downloading ${pct}% (${downloadSize(e.payload.done)} of ${downloadSize(e.payload.total)})`;
  }).catch(()=>()=>{});
  try{
   await invoke('kevo_ears_install_models');
   installed=true;bar.set(EARS_PACK_BYTES,EARS_PACK_BYTES);
   state.textContent='Ready: every hearing model SHA-256 verified. Wake word and transcription can start.';
  }catch(e){
   failed=true;
   state.textContent=`${String(e).replace(/^Error: /,'')} Tap Resume download to continue.`;
  }finally{busy=false;unlisten();render();}
 };
 pause.onclick=()=>{void invoke('kevo_ears_install_cancel');state.textContent='Pausing… what arrived is kept.';};
 const check=async()=>{
  try{installed=await invoke<boolean>('kevo_ears_models_installed');}catch{installed=false;}
  if(installed)state.textContent='Ready: hearing models installed and SHA-256 verified.';
  else if(!busy&&!failed)state.textContent=`Not downloaded (${downloadSize(EARS_PACK_BYTES)}). One tap downloads in AnF; each file is SHA-256 verified before it is used.`;
  render();
 };
 render();
 return {node:h('div',{},h('h4',{text:'Hearing models (wake word + transcription)'}),
  h('p',{class:'hint',text:`Licence: ${EARS_PACK_LICENCE}.`}),state,bar.root,
  h('div',{class:'row'},start,pause)),check};
}

export function offlineModelsPanel(){
 const manager=createLocalAiManager({
  invokeFn:(cmd,args)=>invoke(cmd,args),
  listenFn:async(event,handler)=>listen<DownloadEvent>(event,e=>handler(e.payload)),
 });
 const profiles=OFFICIAL_PROFILES.filter(p=>p.downloadStatus==='available');
 let statuses:ModelStatus[]=[];
 const live=new Map<string,DownloadEvent>();
 const rows=profiles.map(p=>{
  const state=h('p',{role:'status',class:'hint'});
  const bar=downloadBar(`${p.name} download progress`);
  const start=h('button',{type:'button','data-keep-enabled':true,class:'primary',
   text:`Download (${downloadSize(p.sizeBytes)})`}) as HTMLButtonElement;
  const pause=h('button',{type:'button','data-keep-enabled':true,text:'Pause',hidden:true}) as HTMLButtonElement;
  const render=()=>{
   const ev=live.get(p.id);
   const st=statuses.find(s=>s.id===p.id);
   state.textContent=describeInstall(p,st,ev);
   const busy=ev?(ev.phase==='downloading'||ev.phase==='verifying'):!!st?.downloading;
   start.disabled=busy||st?.state==='installed';
   start.textContent=st?.state==='installed'?'Ready'
    :busy?'Downloading…'
    :st?.state==='partial'||ev?.phase==='cancelled'?'Resume download'
    :ev?.phase==='failed'?'Try again'
    :`Download (${downloadSize(p.sizeBytes)})`;
   pause.hidden=!busy;
   if(ev&&(ev.phase==='downloading'||ev.phase==='verifying'))bar.set(ev.done,ev.total);
   else if(st?.state==='partial')bar.set(st.partial_bytes,st.size);
   else if(st?.state==='installed')bar.set(st.size,st.size);
   else bar.hide();
  };
  start.onclick=async()=>{
   live.delete(p.id);
   statuses=statuses.map(s=>s.id===p.id?{...s,downloading:true}:s);render();
   try{await manager.downloadWeights(p.id,()=>{},e=>{live.set(p.id,e);render();});}
   catch{/* the failed/cancelled event already carries the reason */}
   finally{await refresh();}
  };
  pause.onclick=()=>{void manager.cancelDownload(p.id);};
  return {p,render,node:h('div',{},h('h4',{text:`${p.name} · ${p.quant}`}),
   h('p',{class:'hint',text:p.description}),
   h('p',{class:'hint',text:`Licence: ${p.licence}.`}),
   state,bar.root,h('div',{class:'row'},start,pause))};
 });
 const ears=earsRow();
 async function refresh(){
  try{statuses=await manager.getInstallStatus();}catch{statuses=[];}
  for(const r of rows)r.render();
  void ears.check();
 }
 const checker=modelClaimPanel();
 const panel=h('details',{},h('summary',{text:'Offline models'}),
  h('p',{class:'hint',text:'One tap downloads inside AnF — you are never sent to Hugging Face or a browser. Pause keeps what arrived and Resume continues it. Files come from huggingface.co under the hood, are checked against a pinned SHA-256, and activate only if the check passes. If the disk cannot hold a model, AnF says so before downloading.'}),
  checker.panel,...rows.map(r=>r.node),ears.node);
 const clearChecker=()=>{checker.panel.open=false;checker.clear();};
 panel.addEventListener('toggle',()=>{if((panel as HTMLDetailsElement).open)void refresh();else clearChecker();});
 for(const r of rows)r.render();
 return {panel,clearChecker};
}
