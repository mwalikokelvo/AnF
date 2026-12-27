// Small always-on-top helper: volume and media keys, plus opt-in screen help. No microphone.
// Screen help captures only after the Screen button, shows the shot, and sends only after Send.
import {invoke} from '@tauri-apps/api/core';
import {getCurrentWindow} from '@tauri-apps/api/window';
import {h} from '../views/dom';
import './companion.css';
import {parseDocument,receiptLine,DOCUMENT_ACCEPT,type ParsedDocument} from '../../../shared/domain/document-intake';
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
// Drop or pick a document: parsed on this device, receipt shown, then read
// aloud or save as a note. Nothing is uploaded from the companion.
let droppedDoc:ParsedDocument|null=null;
const docStatus=h('p',{role:'status',class:'status',text:'Drop a PDF, MOBI, TXT, EPUB, RTF or FB2 document here.'});
const docPicker=h('input',{type:'file',multiple:'true',accept:DOCUMENT_ACCEPT,'aria-label':'Choose a document'}) as HTMLInputElement;
docPicker.style.display='none';
const readDoc=button('Read aloud','Read the dropped document aloud',()=>{
 if(!droppedDoc){status.textContent='Drop a document first.';return;}
 window.speechSynthesis?.cancel();
 const utterance=new SpeechSynthesisUtterance(droppedDoc.text.slice(0,200000));
 window.speechSynthesis?.speak(utterance);
 status.textContent='Reading “'+droppedDoc.title+'” aloud.';
});
const saveDoc=button('Save note','Save the dropped document as a note',()=>{
 if(!droppedDoc){status.textContent='Drop a document first.';return;}
 const note=new TextEncoder().encode('# '+droppedDoc.title+'\n\n'+droppedDoc.text);
 void invoke('ingest_bytes',note.buffer,{headers:{'x-file-name':encodeURIComponent(droppedDoc.title+'.md')}})
  .then(()=>{status.textContent='Saved as a note on this device.';},e=>{status.textContent=String(e);});
});
const pickDoc=button('Document','Choose a PDF, MOBI, TXT, EPUB, RTF or FB2 document',()=>docPicker.click());
async function takeDocuments(files:File[]){
 for(const file of files){
  try{
   docStatus.textContent='Reading '+file.name+' locally…';
   droppedDoc=await parseDocument(file.name,new Uint8Array(await file.arrayBuffer()),
    label=>{docStatus.textContent=label;});
   docStatus.textContent=receiptLine(droppedDoc);
   // Also copy the original into the local inbox so chat can ask about it.
   void invoke('ingest_bytes',await file.arrayBuffer(),{headers:{'x-file-name':encodeURIComponent(file.name)}}).catch(()=>{});
  }catch(err){docStatus.textContent=String(err).replace(/^Error:\s*/,'');}
 }
}
docPicker.addEventListener('change',()=>{if(docPicker.files)void takeDocuments(Array.from(docPicker.files));docPicker.value='';});
window.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
window.addEventListener('drop',e=>{
 if(!e.dataTransfer?.types.includes('Files'))return;
 e.preventDefault(); // a missed drop must never navigate the companion away
 void takeDocuments(Array.from(e.dataTransfer.files));
});
card.append(h('section',{class:'help','aria-label':'Documents'},docStatus,h('div',{class:'row'},pickDoc,readDoc,saveDoc),docPicker));
root.append(card);
