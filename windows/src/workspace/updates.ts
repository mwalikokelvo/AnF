// Settings > Updates, plus the auto-update popup (update-popup.ts). The app checks on
// launch and every 6 hours and pops the update screen up by itself (user, Dec 22, 2026);
// downloading the file for this machine (size on the button, SHA-256 verified in Rust)
// and opening the installer stay separate taps. Contract: docs/UPDATE-CONTRACT.md.
import {invoke} from '@tauri-apps/api/core';
import {h} from '../views/dom';
import {formatSize,startUpdatePopup,type UpdateCheckResult} from './update-popup';
export {formatSize};
export type UpdateAsset={name:string;size:number;digest:string;url:string};
export type UpdateInfo={current:string;latest:string|null;url:string|null;newer:boolean;ahead:boolean;platform:string;asset:UpdateAsset|null;previous_url:string|null;published_at:string|null;notes:string|null};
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
 const status=h('p',{role:'status',class:'hint',text:'AnF checks GitHub on launch and every 6 hours and pops up when a newer release exists. Nothing is downloaded, run or installed without your tap; you can also check now.'});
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
   info=await invoke<UpdateInfo>('update_check',{auto:false});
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

/** The automatic check behind the popup: the same Rust contract check as the
 *  panel, silent on any failure (update-popup.ts swallows errors). */
export function startDesktopUpdatePopup(root:HTMLElement):()=>void{
 return startUpdatePopup(root,async():Promise<UpdateCheckResult|null>=>{
  const info=await invoke<UpdateInfo>('update_check',{auto:true});
  if(!info.newer||!info.latest)return null;
  const asset=info.asset;
  return {
   offer:{current:info.current,latest:info.latest,newer:info.newer,publishedAt:info.published_at,notes:info.notes,
    sizeLabel:asset?formatSize(asset.size):null,
    actionLabel:asset?`Update now (${formatSize(asset.size)})`:'Open download page',
    progressLabel:asset
     ?`Downloading ${asset.name} (${formatSize(asset.size)}) to your Downloads folder… Progress is not measured yet, so no percentage is shown. Keep AnF open; an interrupted download starts again.`
     :'Opening the download page…'},
   update:async()=>{
    if(!asset){
     if(info.url)await invoke('open_url',{url:info.url});
     return {message:'Download page opened. Pick the file for this machine there and check its SHA-256 against the release sums.',
      guidance:installGuidance(info.platform)};
    }
    const path=await invoke<string>('update_download',{name:asset.name,size:asset.size,digest:asset.digest});
    return {message:`Verified complete: ${path} matches the release SHA-256. Nothing has been run.`,
     guidance:installGuidance(info.platform),
     next:{label:'Open installer',run:async()=>{
      await invoke('update_open_installer');
      return 'Installer opened. Follow it to finish; your data is kept.';
     }}};
   },
  };
 });
}
