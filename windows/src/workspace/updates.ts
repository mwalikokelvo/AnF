// Settings > Updates. Three separate taps, never fewer: check, download the file for this
// machine (size on the button, SHA-256 verified in Rust), then open the installer yourself.
// Nothing is checked, downloaded or run in the background. Contract: docs/UPDATE-CONTRACT.md.
import {invoke} from '@tauri-apps/api/core';
import {h} from '../views/dom';
export type UpdateAsset={name:string;size:number;digest:string;url:string};
export type UpdateInfo={current:string;latest:string|null;url:string|null;newer:boolean;ahead:boolean;platform:string;asset:UpdateAsset|null;previous_url:string|null};
/** Decimal megabytes, the way release pages and data plans count them. */
export function formatSize(bytes:number):string{
 if(bytes<1_000_000)return `${Math.max(1,Math.round(bytes/1000))} KB`;
 const mb=bytes/1_000_000;
 return mb>=1000?`${(mb/1000).toFixed(1)} GB`:`${Math.round(mb)} MB`;
}
/** What to tell the person; kept apart from the DOM so it can be tested. */
export function updateMessage(i:UpdateInfo):string{
 if(!i.latest)return `You have ${i.current}. No release has been published yet.`;
 if(i.ahead)return `You have ${i.current}; the latest published release is ${i.latest}. You are ahead of it, so there is nothing to download.`;
 if(!i.newer)return `You have ${i.current}, the latest published version.`;
 return i.asset
  ?`Version ${i.latest} is available for ${i.platform}. You have ${i.current}. Nothing downloads until you tap Download.`
  :`Version ${i.latest} is available. You have ${i.current}. It has no verified file for this ${i.platform} machine, so the download page is the honest route — pick your file there and check its SHA-256.`;
}
/** Install-over guidance, at the moment it matters and correct for this system. */
export function installGuidance(platform:string):string{
 return platform==='Windows'
  ?'Before opening it: quit AnF from its tray menu first. The installer updates in place and keeps your data — do not uninstall first. SmartScreen will warn because the installer is unsigned; the SHA-256 matching proves the download is complete and unchanged from the release, not that Windows knows the publisher.'
  :platform==='Linux'
   ?'Quit AnF first, then open the AppImage. It runs as it is and keeps your data; your previous versioned file stays where it was. The SHA-256 matching proves the download is complete and unchanged from the release.'
   :'Quit AnF first. Your data is kept, and your previous versioned file stays where it was.';
}
export function updatesPanel(){
 const status=h('p',{role:'status',class:'hint',text:'Checks GitHub for a newer AnF release only when you press the button. Nothing is downloaded, run or installed for you.'});
 const guidance=h('p',{class:'hint',hidden:true});
 const check=h('button',{type:'button','data-keep-enabled':true,class:'primary',text:'Check for updates'}) as HTMLButtonElement;
 const download=h('button',{type:'button','data-keep-enabled':true,hidden:true}) as HTMLButtonElement;
 const openInstaller=h('button',{type:'button','data-keep-enabled':true,class:'primary',text:'Open installer',hidden:true}) as HTMLButtonElement;
 const open=h('button',{type:'button','data-keep-enabled':true,text:'Open download page',hidden:true}) as HTMLButtonElement;
 const previous=h('button',{type:'button','data-keep-enabled':true,text:'Previous release page',hidden:true}) as HTMLButtonElement;
 let info:UpdateInfo|null=null;
 open.onclick=()=>{if(info?.url)void invoke('open_url',{url:info.url});};
 previous.onclick=()=>{if(info?.previous_url)void invoke('open_url',{url:info.previous_url});};
 openInstaller.onclick=async()=>{
  try{await invoke('update_open_installer');}
  catch(e){status.textContent=String(e);} // button stays: Rust re-hashes on every tap, so a retry is safe
 };
 download.onclick=async()=>{
  const asset=info?.asset;if(!asset||!info)return;
  download.disabled=true;check.disabled=true;openInstaller.hidden=true;
  status.textContent=`Downloading ${asset.name} (${formatSize(asset.size)}) to your Downloads folder… keep AnF open. There is no resume yet, so an interrupted download starts again.`;
  try{
   const path=await invoke<string>('update_download',{name:asset.name,size:asset.size,digest:asset.digest});
   status.textContent=`Verified complete: ${path} matches the release SHA-256. Nothing has been run.`;
   guidance.textContent=installGuidance(info.platform);guidance.hidden=false;
   openInstaller.hidden=false;download.hidden=true;
  }catch(e){status.textContent=String(e);}
  finally{download.disabled=false;check.disabled=false;}
 };
 check.onclick=async()=>{
  check.disabled=true;open.hidden=true;download.hidden=true;openInstaller.hidden=true;previous.hidden=true;guidance.hidden=true;status.textContent='Checking…';
  try{
   info=await invoke<UpdateInfo>('update_check');
   status.textContent=updateMessage(info);
   if(info.newer&&info.asset){download.textContent=`Download ${info.latest} (${formatSize(info.asset.size)})`;download.hidden=false;}
   open.hidden=!(info.newer&&info.url);
   previous.hidden=!info.previous_url; // keep-previous stays reachable even when already current
  }
  catch(e){info=null;status.textContent=String(e);}
  finally{check.disabled=false;}
 };
 return h('details',{},h('summary',{text:'Updates'}),status,guidance,h('div',{class:'row'},check,download,openInstaller,open,previous));
}
