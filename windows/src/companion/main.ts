// Small always-on-top helper: volume and media keys, plus opt-in screen help. No microphone.
// Screen help captures only after the Screen button, shows the shot, and sends only after Send.
import {invoke} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {h} from '../views/dom';
import '../always-forever-sans.css';
import './companion.css';
import '../workspace/form-ux.css';
import {installFormUx} from '../workspace/form-ux';
installFormUx();
import {parseDocument,DOCUMENT_ACCEPT,IntakeQueue,savedForNativeReader,NATIVE_READER_EXTS,documentExt,type IntakeItem} from '../../../shared/domain/document-intake';
import {attachmentTravelLabel} from '../core/attachments';
const root=document.getElementById('companion-root')!;
const status=h('p',{role:'status',class:'status',text:'Hi! I can change the volume.'});
let compact=false;
const key=(direction:string,done:string)=>()=>void invoke('companion_key',{direction}).then(()=>{status.textContent=done;},e=>{status.textContent=String(e);});
const button=(label:string,title:string,onclick:()=>void)=>h('button',{type:'button','aria-label':title,title,text:label,onclick});
const fold=button('▾','Collapse',()=>{compact=!compact;card.classList.toggle('compact',compact);fold.textContent=compact?'▴':'▾';const label=compact?'Expand':'Collapse';fold.title=label;fold.setAttribute('aria-label',label);void invoke('companion_compact',{compact});});
const play=button('Play/Pause','Play or pause media',key('play','Play or pause sent.'));play.className='primary';
const card=h('main',{class:'card'},
 h('div',{class:'bar','data-tauri-drag-region':true},h('span',{class:'eyes','aria-hidden':'true'},h('i'),h('i')),h('span',{class:'name',text:'AnF'}),
  fold,
  button('✕','Close',()=>void getCurrentWindow().hide().then(()=>invoke('companion_close')))),
 status,
 h('div',{class:'row'},button('Vol −','Volume down',key('down','Volume down.')),button('Vol +','Volume up',key('up','Volume up.')),button('Mute','Mute or unmute',key('mute','Mute toggled.')),play));
// Screen help: capture -> preview -> Send -> answer. The screenshot lives only in this variable.
let shot:string|null=null,provider='';
const question=h('textarea',{rows:'2',maxlength:'2000',placeholder:'What do you need help with?','aria-label':'Question about the screenshot'}) as HTMLTextAreaElement;
const preview=h('img',{alt:'Screenshot that will be sent'}) as HTMLImageElement;
const answer=h('p',{class:'answer',tabindex:'0'});
const send=button('Send','Send the screenshot and question',()=>void ask());send.className='primary';
const cancel=button('Cancel','Discard the screenshot',()=>close());
const help=h('section',{class:'help',hidden:true},preview,question,h('div',{class:'row'},send,cancel),answer);
const close=()=>{shot=null;provider='';fold.disabled=false;preview.removeAttribute('src');question.value='';answer.textContent='';help.hidden=true;send.disabled=false;void invoke('companion_expand',{open:false});status.textContent='Screenshot discarded.';};
// While a request is out, the other buttons are off, so a late reply can never touch a newer capture.
const busy=(on:boolean)=>{send.disabled=on;cancel.disabled=on;screenButton.disabled=on;};
async function ask(){
 if(!shot)return;busy(true);answer.textContent='';status.textContent='Sending…';
 try{answer.textContent=await invoke<string>('screen_help_ask',{provider,image:shot,question:question.value});status.textContent='Answer ready. The screenshot was not saved.';shot=null;preview.removeAttribute('src');}
 catch(e){status.textContent=String(e);}
 finally{busy(false);}
}
const screenButton=button('Screen','Ask about my screen',async()=>{
 status.textContent='Capturing…';
 try{
  const result=await invoke<{image:string;provider:string}>('screen_help_capture');
  shot=result.image;provider=result.provider;compact=false;card.classList.remove('compact');fold.textContent='▾';fold.title='Collapse';fold.setAttribute('aria-label','Collapse');fold.disabled=true;preview.src=`data:image/jpeg;base64,${shot}`;answer.textContent='';help.hidden=false;
  await invoke('companion_expand',{open:true});question.focus();
  status.textContent=`This screenshot goes to ${result.provider} only if you press Send.`;
 }catch(e){status.textContent=String(e);}
});
fold.before(screenButton);card.append(help);
// Drop or pick files: parsed on this device into a queue (progress,
// cancel, retry, dedupe), each with a truthful receipt and actions.
// Nothing is uploaded from the companion; Ask names the actual
// provider from Settings and confirms first (local = no warning).
const docStatus=h('p',{role:'status',class:'status',text:'Drop books, documents, archives, audio or images here.'});
const docList=h('div',{class:'doc-list','aria-live':'polite'});
const docPicker=h('input',{type:'file',multiple:'true',accept:DOCUMENT_ACCEPT,'aria-label':'Choose a file'}) as HTMLInputElement;
docPicker.style.display='none';
const filesById=new Map<number,File>();
const pathsById=new Map<number,string>();
const ingestNotesById=new Map<number,string>();
const docQueue:IntakeQueue=new IntakeQueue(async(item)=>{
 const file=filesById.get(item.id);
 if(!file)throw new Error('That file is no longer available. Choose it again.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 try{
  return await parseDocument(file.name,bytes,label=>{item.progress=label;renderDocs();});
 }catch(err){
  if((NATIVE_READER_EXTS as readonly string[]).includes(documentExt(file.name))){
   return savedForNativeReader(file.name,bytes);
  }
  throw err;
 }
},renderDocs,()=>new Set(docQueue.items.filter(i=>i.state==='done'&&i.hash).map(i=>i.hash!)),
async(_doc,item)=>{
 const file=filesById.get(item.id)!;
 try{
  const saved=await invoke<{path:string}>('ingest_bytes',await file.arrayBuffer(),
   {headers:{'x-file-name':encodeURIComponent(file.name)}});
  pathsById.set(item.id,saved.path);
 }catch(err){
  // Surfaced on the card: Ask is unavailable without the inbox copy.
  ingestNotesById.set(item.id,'Could not copy into the local inbox ('
   +String(err).replace(/^Error:\s*/,'')+'), so Ask about this is unavailable.');
 }
});
function docCard(item:IntakeItem){
 const buttons:HTMLElement[]=[];
 if(item.state==='queued'||item.state==='reading'){
  buttons.push(button('Cancel','Cancel reading '+item.name,()=>docQueue.cancel(item.id)));
 }
 if(item.state==='error'||item.state==='cancelled'){
  buttons.push(button('Retry','Retry reading '+item.name,()=>docQueue.retry(item.id)));
 }
 const extras:HTMLElement[]=[];
 if(item.state==='done'&&item.doc){
  const doc=item.doc;const file=filesById.get(item.id);
  const ask=async(query:string,label:string)=>{
   const path=pathsById.get(item.id);
   if(!path){status.textContent=ingestNotesById.get(item.id)??'Ask is unavailable for this file.';return;}
   // Name the actual destination before anything travels: the provider
   // from Settings, the offline AI when local (no send warning then —
   // nothing leaves this device), or browser mode, where Ask here
   // cannot send at all and the file must be attached by hand.
   let settings:{chatMode?:string;chatProvider?:string;browserProvider?:string};
   try{
    settings=(await invoke<{settings:typeof settings}>('boot')).settings;
   }catch{
    docStatus.textContent='Could not confirm which AI provider is chosen, so nothing was sent. Check Settings, then press '+label+' again.';
    return;
   }
   const labels:Record<string,string>={claude:'Claude',openai:'ChatGPT',gemini:'Gemini',notebook:'Gemini Notebook',local:'the offline AI on this device'};
   if(settings.chatMode==='browser'){
    delete docStatus.dataset.armed;
    docStatus.textContent='Chat is in browser mode ('+(labels[settings.browserProvider??'']??'your browser AI')
     +'), so Ask here cannot send “'+doc.title+'”. Attach the file there yourself, or switch to an API/local provider in Settings.';
    return;
   }
   const provider=settings.chatProvider??'local';
   const travel=attachmentTravelLabel(doc.fileName,doc.byteSize);
   if(provider!=='local'&&docStatus.dataset.armed!==item.id+label+provider){
    docStatus.dataset.armed=item.id+label+provider;
    docStatus.textContent=label+' sends '+travel+' from “'+doc.title
     +'” to '+(labels[provider]??provider)+'. Press '+label+' again to send, or ignore to keep it local.';
    return;
   }
   delete docStatus.dataset.armed;
   docStatus.textContent=provider==='local'
    ?'Asking the offline AI on this device — nothing leaves it…':'Asking…';
   void invoke<{text:string;notice?:string}>('chat_send',
    {query,context:{kind:'file',name:doc.fileName,path}})
    .then(reply=>{answer.textContent=reply.text;help.hidden=false;
      docStatus.textContent=reply.notice??'Answer ready.';},
     err=>{docStatus.textContent=String(err).replace(/^Error:\s*/,'');});
  };
  buttons.push(button('Ask about this','Ask about '+doc.title,
   ()=>void ask('About “'+doc.title+'”: what is this about? Answer from the document.','Ask about this')));
  buttons.push(button('Summarize','Summarize '+doc.title,
   ()=>void ask('Summarize “'+doc.title+'”. List main points and say that this covers selected excerpts.','Summarize')));
  buttons.push(button('Open reader','Read '+doc.title,()=>{
   answer.textContent=doc.text.slice(0,60000);help.hidden=false;
   docStatus.textContent='Reading “'+doc.title+'” locally.';
  }));
  buttons.push(button('Read aloud','Read '+doc.title+' aloud',()=>{
   window.speechSynthesis?.cancel();
   window.speechSynthesis?.speak(new SpeechSynthesisUtterance(doc.text.slice(0,200000)));
   status.textContent='Reading “'+doc.title+'” aloud.';
  }));
  buttons.push(button('Save note','Save '+doc.title+' as a note',()=>{
   const note=new TextEncoder().encode('# '+doc.title+'\n\n'+doc.text);
   void invoke('ingest_bytes',note.buffer,{headers:{'x-file-name':encodeURIComponent(doc.title+'.md')}})
    .then(()=>{status.textContent='Saved as a note on this device.';},
     e=>{status.textContent=String(e).replace(/^Error:\s*/,'');});
  }));
  if(doc.kind==='audio'&&file){
   const player=h('audio',{controls:'true',preload:'metadata','aria-label':'Play '+doc.title}) as HTMLAudioElement;
   player.src=URL.createObjectURL(file);extras.push(player);
  }
  if(doc.preview){
   const img=h('img',{alt:'Preview of '+doc.title}) as HTMLImageElement;
   img.src=URL.createObjectURL(new Blob([doc.preview.bytes as BlobPart],{type:doc.preview.mime}));
   img.style.maxWidth='100%';extras.push(img);
  }
 }
 const note=ingestNotesById.get(item.id);
 return h('article',{class:'doc-card'},
  h('strong',{text:item.doc?.title??item.name}),
  h('p',{class:'status',text:item.progress+(note?' '+note:'')}),
  ...extras,
  buttons.length?h('div',{class:'row'},...buttons):null);
}
function renderDocs(){docList.replaceChildren(...docQueue.items.map(docCard));}
const pickDoc=button('Document','Choose books, documents, archives, audio or images',()=>docPicker.click());
function takeDocuments(files:File[]){
 if(!files.length)return;
 docQueue.add(files.map(f=>f.name),
  items=>items.forEach((item,i)=>filesById.set(item.id,files[i])));
 docStatus.textContent='Reading '+files.length+(files.length===1?' file':' files')+' locally…';
}
docPicker.addEventListener('change',()=>{if(docPicker.files)takeDocuments(Array.from(docPicker.files));docPicker.value='';});
window.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
window.addEventListener('drop',e=>{
 if(!e.dataTransfer?.types.includes('Files'))return;
 e.preventDefault(); // a missed drop must never navigate the companion away
 takeDocuments(Array.from(e.dataTransfer.files));
});
card.append(h('section',{class:'help','aria-label':'Documents'},docStatus,docList,h('div',{class:'row'},pickDoc),docPicker));
root.append(card);
