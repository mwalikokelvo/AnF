import {createNativeMusicPlayer} from '../../windows/src/workspace/native-music-player';
import {spotubeAvailable,spotubeRequest} from './spotube';
import {nativeMediaPanel,phoneMusicPanel} from './native-media';
import {marketplacePanel,restoreTheme,restoreFont} from './addons';
import {snapshotPanel,type SavedVersion} from '../../windows/src/workspace/snapshot-panel';
import {createRepository,vaultCall} from './native-vault';
import {vaultPanel} from '../../windows/src/workspace/vault-panel';
import {workflowButtons} from '../../windows/src/workspace/workflows';
import {quickCapture} from '../../windows/src/workspace/quick-capture';
import {createMusicHub} from '../../windows/src/workspace/music-hub';
import {createAudioStudio} from '../../windows/src/workspace/audio-studio';
import {backupTools} from '../../windows/src/workspace/backup-tools';
import {createStudio} from '../../windows/src/workspace/studio';
import {appendDraft} from '../../windows/src/workspace/knowledge-data';
import {createSaveAlert} from '../../windows/src/workspace/save-alert';
import {libraryCard,refreshLibrary,libraryControls} from '../../windows/src/workspace/library';
import {createDashboard,foldGuidance} from '../../windows/src/workspace/dashboard';
import {assertCaptureReadback,captureText,dayName} from '../../windows/src/workspace/dashboard-data';
import {createReader} from '../../windows/src/workspace/reader';
import {clipText} from '../../windows/src/workspace/reader-data';
import {summaries,readProject,backupProjects,summary,signature,type Summary} from './storage';
import {newSyncId,toWire,fromWire,syncFailureKind,utf8Prefix,restoreEitherHost,type Snapshot} from './sync';
import {androidBuildStamp,androidVersion,androidVersionLabel} from './app-version';
import {compareVersions,newerAndroidRelease,pickAndroidRelease,resolveBuildIdentity,runManualUpdateCheck,startUpdatePopup,type UpdateCheckResult} from '../../windows/src/workspace/update-popup';
import {decryptPack,encryptPack} from '../../windows/src/workspace/encrypted-pack';
import '../../windows/src/always-forever-sans.css';
import './style.css';
import '../../windows/src/workspace/anf-design.css';
import '../../windows/src/workspace/anf-color.css';
import './anf-color.css';
import '../../windows/src/workspace/anf-glass.css';
import '../../windows/src/workspace/form-ux.css';
import {installFormUx} from '../../windows/src/workspace/form-ux';
installFormUx();
import {sectionIcon,wordmark} from '../../windows/src/workspace/anf-brand';
import {h} from '../../windows/src/views/dom';
import {createWritingEditor,renderWriting} from '../../windows/src/workspace/writing';
import {readDocumentReceipt} from './documents';
import {receiptLine} from '../../shared/domain/document-intake';
import {paginatedResponse} from '../../windows/src/workspace/response-pages';
import {followups,needsClarification,documentQuestion} from '../../windows/src/workspace/followups';
import {restoreInPlace,mergeReply,type Project} from './project-data';
import {createDeskCompanionView} from './desk-companion';
import {brainAsk,brainCancel,brainDelete,brainDownload,brainStatus,brainAskModel,brainCanUsePcFallback,modelFitsPhone,BrainStoppedError,benchmarkLine,speakSentence,lowRamPreselect,lowRamAdvice} from './phone-brain';
import {createWakeCard} from './wake';
import {accountSyncPanel} from './account-sync';
import {studyCommand,loadSprint,saveSprint,emptySprint,completeDayWithProof,currentDay,todayLine} from '../../shared/domain/study-sprint';
declare global {interface Window {AnFAndroid?:{spotubeAvailable?():boolean;spotubeRequest?(id:string,operation:string):void;openSpotify?():void;mediaRequest?(id:string,operation:string,json:string):void;addonRequest?(id:string,operation:string,json:string):void;vaultRequest?(id:string,operation:string,json:string):void;exportAudio?(name:string,base64:string):void;quickCaptureReady?():void;haptic?():void;linkRequest(id:string,code:string,path:string,json:string):void;openProvider(id:string):void;checkUpdate?(id:string):void;downloadUpdate?(id:string,url:string,size:string,digest:string):void;cancelUpdateDownload?():void;installUpdate?():string;searchWeb(query:string,enabled:boolean):void;copy(text:string):void;export(name:string,text:string,mime:string):void;speak(text:string):void;speakQueued?(text:string,token:string,rate:number,voiceName:string,pitch:number):boolean;stopSpeaking():void;brainStatus?():string;brainDownload?(id:string,modelId:string,token:string):void;brainAsk?(id:string,modelId:string,prompt:string,historyJson:string,token:string):void;brainCancel?(token:string):void;brainCancelKind?(token:string,kind:string):void;brainDelete?(id:string,modelId:string,token:string):void;wakeSet?(json:string):string;wakeCancel?(session:string):string;wakeStatus?():string;wakeOpenExactAlarmSettings?():void;wakeOpenFullScreenSettings?():void;wakeOpenNotificationSettings?():void;wakeOpenBatterySettings?():void;};anfUpdateResult?:(id:string,value:string)=>void;anfUpdateDownloadResult?:(id:string,error:string)=>void;anfUpdateProgress?:(phase:string,done:number,total:number)=>void;linkResult:(id:string,value:string,error:string)=>void;nativeNotice:(s:string)=>void;nativeBack:()=>boolean;nativeKeyboard:(visible:boolean)=>void;}}
const native=window.AnFAndroid;
const root=document.getElementById('app')!;
const status=h('p',{role:'status',class:'status',text:'Opening your workspace…'});
window.nativeNotice=s=>{status.textContent=s;};
const notify=window.nativeNotice;
const homeWake=createWakeCard(native,notify);
const deskWake=createWakeCard(native,notify);
const dbReady=new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('coucou-mobile',1);req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
const repository=createRepository(dbReady);
function fresh():Project{return{id:crypto.randomUUID(),name:'New conversation',draft:'',prompt:'',notes:[],sources:[],updated:Date.now()};}
let lastSaved:string|undefined;
let project=fresh(),saveTimer:ReturnType<typeof setTimeout>|undefined,saveQueue=Promise.resolve(),active='home',busy=false;
let pairingGeneration=0,voiceGeneration=0,viewGeneration=0;
class PairingChanged extends Error {}
function requirePairing(generation:number){if(generation!==pairingGeneration)throw new PairingChanged('Pairing changed');}
const title=h('input',{'aria-label':'Conversation title',class:'title-input',maxlength:160,value:project.name});
const prompt=h('textarea',{'aria-label':'Your question',maxlength:100000,placeholder:'What would you like to explore?'});
const draft=h('textarea',{'aria-label':'Your writing',maxlength:200000,placeholder:'Start writing here…'});
const reply=h('textarea',{'aria-label':'Browser reply',maxlength:200000,placeholder:'Paste a reply from your browser here to keep it in this conversation.'});
const followupHost=h('div',{class:'row','aria-label':'Suggested follow-up questions'});
function renderFollowups(){followupHost.replaceChildren(...(project.notes.length||project.sources.length?followups(project.sources.length>0):[]).map(item=>button(item.label,()=>{prompt.value=item.question;documentReview.replaceChildren();autosave();show('chat');notify('Follow-up prepared. Use the same browser conversation for its recent context; review document excerpts before sharing.');})));}
const historyList=h('div',{class:'history-list'}),sourceList=h('div',{class:'document-shelf'}),notes=h('div',{class:'notes'});
const search=h('input',{type:'search',placeholder:'Find a conversation…','aria-label':'Search conversations'});
const drawer=h('aside',{class:'drawer',hidden:true,'aria-label':'Conversation history'});
const panels=new Map<string,HTMLElement>(),nav=h('nav',{'aria-label':'Workspace sections',class:'bottom-nav'}),host=h('main');
const button=(label:string,action:()=>void,cls='')=>h('button',{text:label,type:'button',class:cls,onclick:action});
const pairingAccess=new WeakSet<HTMLElement>();
const run=async(fn:()=>Promise<void>,keepBrainStop=false,allowPairingChange=false)=>{if(busy)return;busy=true;editor.setReadOnly(true);const controls=Array.from(root.querySelectorAll<HTMLInputElement>('button,input,textarea,select')).filter(el=>(el.dataset.keepEnabled!=='1'||(el===brainStopBtn&&!keepBrainStop))&&(!allowPairingChange||!pairingAccess.has(el))).map(el=>({el,disabled:el.disabled}));controls.forEach(({el})=>el.disabled=true);root.setAttribute('aria-busy','true');try{await fn();}catch(e){if(!(e instanceof PairingChanged))notify(String(e).replace(/^Error: /,''));}finally{busy=false;editor.setReadOnly(false);controls.forEach(({el,disabled})=>el.disabled=disabled);root.setAttribute('aria-busy','false');}};
const editor=createWritingEditor(draft,()=>autosave(),notify);
function collect(){project.name=title.value.trim()||'New conversation';project.prompt=prompt.value;project.draft=draft.value;project.pendingReply=reply.value;project.responseLength=responseLength.value;project.replyPlacement=replyPlacement.value;return structuredClone(project);}
async function save(){if(saveTimer)clearTimeout(saveTimer);const snapshot=collect();const key=signature(snapshot);saveQueue=saveQueue.catch(()=>{}).then(async()=>{if(lastSaved===key)return;snapshot.updated=Date.now();await repository.put([snapshot]);lastSaved=key;if(project.id===snapshot.id)project.updated=snapshot.updated;});try{await saveQueue;}catch(e){saveAlert.failed(e);throw e;}saveAlert.saved();notify('Saved on this device.');}
function autosave(){if(saveTimer)clearTimeout(saveTimer);notify('Saving…');saveTimer=setTimeout(()=>void save().catch(()=>{/* shown and retried by saveAlert */}),600);}
const saveAlert=createSaveAlert({retry:()=>save(),keepCopy:{label:'Export draft as a file',run:()=>exportText((title.value.trim()||'Recovered draft')+'.txt',draft.value,'text/plain')}});
async function all():Promise<Project[]>{await saveQueue;return repository.backup();}
async function projectSummaries(query=''){await saveQueue;return repository.list(query);}
async function getProject(id:string){await saveQueue;return repository.get(id);}
let searchEpoch=0;
async function refreshHistory(){const epoch=++searchEpoch,query=search.value.trim().toLocaleLowerCase();const list=await projectSummaries(query);if(epoch!==searchEpoch)return;historyList.replaceChildren(...list.map(p=>button(p.name+'\n'+new Date(p.updated).toLocaleDateString(),()=>void run(async()=>{await save();const latest=await getProject(p.id);if(!latest)throw Error('Conversation could not be found.');project=latest;load();drawer.hidden=true;show('chat');}),'history-item')));if(!list.length)historyList.append(h('p',{text:'No saved conversations match.'}));}
const reader=createReader(()=>{autosave();refreshLibrary(sourceList);},(text,source)=>{draft.value=clipText(draft.value,text,source);editor.refresh(project.id);autosave();},notify,(text,source)=>{prompt.value='Explain this excerpt from '+source+':\n\n'+text;show('chat');autosave();notify('Question prepared. Choose Ask my Windows PC when ready.');});
function renderSources(){reader.close();documentReview.replaceChildren();renderFollowups();sourceList.replaceChildren(...project.sources.map((s,index)=>libraryCard(s,button('Open reader',()=>reader.open(s)),h('details',{},h('summary',{text:'Read document text'}),h('pre',{text:s.text.slice(0,1200)+(s.text.length>1200?'\n... Open reader for the full text.':'')})),button('Use text in writing',()=>{try{draft.value=appendDraft(draft.value,s.text);editor.refresh(project.id);autosave();show('writing');notify('Text appended to writing.');}catch{notify('This document is too long for the draft. Open the reader and clip a section instead.');}}),button('Remove from conversation',()=>{project.sources.splice(index,1);renderSources();autosave();}))));if(!project.sources.length)sourceList.append(h('div',{class:'empty-state',text:'No documents.'}));refreshLibrary(sourceList);}
let shownNotes=40;
function renderNotes(){renderFollowups();notes.replaceChildren(...project.notes.slice(-shownNotes).map(n=>h('article',{class:'note'},h('h3',{text:n.role}),n.role==='You'?h('pre',{text:n.text}):paginatedResponse(n.text))));if(project.notes.length>shownNotes){const earlier=button('Show earlier messages',()=>{shownNotes+=40;renderNotes();});notes.prepend(earlier);}}
function load(persisted=true){documentReview.replaceChildren();shownNotes=40;reply.value=project.pendingReply||'';responseLength.value=project.responseLength||'standard';replyPlacement.value=project.replyPlacement||'append';title.value=project.name;prompt.value=project.prompt;draft.value=project.draft;editor.refresh(project.id);renderSources();renderNotes();lastSaved=persisted?signature(collect()):undefined;notify('Opened saved conversation.');}
const modeOf:Record<string,'read'|'ask'|'listen'|'keep'>={home:'read',documents:'read',writing:'read',chat:'ask',music:'listen',audio:'listen',settings:'keep',companion:'ask'};
const modeLabels={read:'Reader',ask:'Assistant',listen:'Music'} as const;
let workspaceMode:'read'|'ask'|'listen'='read';
const modeRail=h('div',{class:'mode-rail',role:'tablist','aria-label':'Workspace modes'});
function paintModes(){for(const b of modeRail.querySelectorAll('button'))b.setAttribute('aria-selected',b.getAttribute('data-mode')===workspaceMode?'true':'false');for(const b of nav.querySelectorAll('button')){const group=b.getAttribute('data-mode');b.hidden=group!=='keep'&&group!==workspaceMode;}}
function show(id:string){const leavingHome=active==='home'&&id!=='home';if(active==='audio'&&id!=='audio')audioStudio.clearLectureCard();const group=modeOf[id];if(group&&group!=='keep'&&group!==workspaceMode){workspaceMode=group;paintModes();}document.body.classList.toggle('music-view',id==='music');if(active!==id)viewGeneration++;active=id;if(id==='home'){void dashboard.refresh();homeWake.refresh();}if(id==='companion'){deskWake.refresh();void syncCompanionState();}if(id==='chat')refreshBrainPanel();for(const [key,panel]of panels)panel.hidden=key!==id;nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',b.dataset.view===id?'page':'false'));host.scrollTop=0;if(leavingHome)document.dispatchEvent(new Event('anf-home-left'));}
function section(id:string,label:string,...children:Node[]){const p=h('section',{'aria-label':label,class:'panel'},...children);panels.set(id,p);host.append(p);const b=button(label,()=>show(id));b.replaceChildren(sectionIcon(id),h('span',{text:label}));b.dataset.view=id;b.dataset.mode=modeOf[id]||'keep';if(id==='settings')pairingAccess.add(b);nav.append(b);paintModes();}
for(const id of ['read','ask','listen'] as const){const tab=h('button',{type:'button',role:'tab',text:modeLabels[id],'data-mode':id,'aria-selected':id==='read'?'true':'false'});tab.addEventListener('click',()=>show(id==='read'?'documents':id==='ask'?'chat':'music'));modeRail.append(tab);}
const documentMedia=h('div',{'aria-label':'Document preview or audio player'});
let documentMediaUrl='';
const file=h('input',{type:'file',multiple:'true',accept:'.pdf,.mobi,.azw3,.azw,.prc,.txt,.epub,.rtf,.fb2,.docx,.odt,.html,.htm,.md,.markdown,.cbz,.djvu,.zip,.m4b,.mp3,.m4a,.ogg,.opus,.wav,.flac,.jpg,.jpeg,.png,.webp,.csv,.json,.log','aria-label':'Choose books, documents, archives, audio or images'});
async function addDocumentFiles(chosen:File[]){
  // Queue with per-file receipts: one bad file or the four-source cap
  // never blocks the rest, and every file reports its own outcome.
  const outcomes:string[]=[];
  for(const selected of chosen){
    try{
      if(project.sources.length>=4)throw Error('Keep up to four documents per conversation. Remove one, then choose it again.');
      notify('Reading '+selected.name+' locally…');
      const doc=await readDocumentReceipt(selected,notify);
      if(project.sources.some(s=>s.hash===doc.contentHash)){
        outcomes.push(selected.name+': already in your library — not added twice.');
        continue;
      }
      project.sources.push({name:selected.name,title:doc.title,authors:doc.authors,chapters:doc.chapters.map(c=>c.title),hash:doc.contentHash,text:doc.text});
      // Wire the parsed preview/player instead of discarding them:
      // image/CBZ first page, or an audio player for the picked file.
      if(documentMediaUrl)URL.revokeObjectURL(documentMediaUrl);
      documentMediaUrl='';
      if(doc.preview){
        documentMediaUrl=URL.createObjectURL(new Blob([doc.preview.bytes as BlobPart],{type:doc.preview.mime}));
        const img=h('img',{alt:'Preview of '+doc.title,src:documentMediaUrl}) as HTMLImageElement;
        img.style.maxWidth='100%';
        documentMedia.replaceChildren(h('p',{class:'muted',text:receiptLine(doc)}),img);
      }else if(doc.kind==='audio'){
        documentMediaUrl=URL.createObjectURL(selected);
        const player=h('audio',{controls:'true',preload:'metadata','aria-label':'Play '+doc.title,src:documentMediaUrl});
        documentMedia.replaceChildren(h('p',{class:'muted',text:receiptLine(doc)}),player);
      }
      renderSources();await save();show('documents');
      outcomes.push(receiptLine(doc));
    }catch(err){
      outcomes.push(selected.name+': '+String(err).replace(/^Error: /,''));
    }
  }
  if(outcomes.length)notify(outcomes.join('\n'));
}
file.addEventListener('change',()=>void run(async()=>{try{await addDocumentFiles(Array.from(file.files??[]));}finally{file.value='';}}));
// Share / open-with: the native side hands over name + base64 (size-capped
// there); parsing still happens here, on-device.
(window as unknown as {coucouSharedDocument:(name:string,base64:string)=>void}).coucouSharedDocument=(name,base64)=>{
  void run(async()=>{
    const binary=atob(base64);const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    await addDocumentFiles([new File([bytes],name)]);
  });
};
function exportText(name:string,text:string,mime:string){if(new TextEncoder().encode(text).length>16_000_000){notify('This export exceeds 16 MB. Export smaller conversations separately.');return;}if(native){native.export(name,text,mime);return;}const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=h('a',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const contextScope=h('select',{'aria-label':'AI context'},...[["loaded","Loaded documents"],["document","First document"],["draft","Active draft"],["none","General - no saved context"]].map(([value,text])=>h('option',{value,text})));
const responseLength=h('select',{'aria-label':'Requested response length'},h('option',{value:'standard',text:'Standard response'}),h('option',{value:'long',text:'Aim for 1,700 words per part'}));
function browserQuestion(){return prompt.value+(responseLength.value==='long'?'\n\nPlease aim for approximately 1,700 words in this part, with clear sections. I can ask for the next part afterward.':'');}
const replyPlacement=h('select',{'aria-label':'Save reply into writing'},h('option',{value:'append',text:'Append to current writing'}),h('option',{value:'replace',text:'Replace current writing'}));
const webSwitch=h('input',{type:'checkbox','aria-label':'Search the web'}),webQuery=h('input',{type:'search',maxlength:1000,'aria-label':'Public web search terms',placeholder:'Enter public search terms'});
const webStatus=h('p',{class:'muted',text:'Off · Search opens only after you enable it and press Search.'});
webSwitch.addEventListener('change',()=>{webStatus.textContent=webSwitch.checked?'On · Only your search terms go to DuckDuckGo.':'Off · AnF will not start new searches. Existing browser tabs are separate.';});
const webResearch=h('article',{class:'callout'},h('label',{},webSwitch,' Search the web'),webStatus,webQuery,button('Search in browser',()=>{if(!webSwitch.checked){notify('Turn on Search the web first.');return;}if(!webQuery.value.trim()){notify('Enter public search terms first.');return;}if(native)native.searchWeb(webQuery.value,true);else notify('External search opens from the installed Android app.');}),h('p',{class:'muted',text:'Search uses your browser. AnF does not automatically retrieve results or send documents. Saved document text remains local.'}));
const chosenProvider=h('select',{'aria-label':'Document question destination'},...['ChatGPT','Gemini','Claude','NotebookLM'].map(label=>h('option',{value:label,text:label})));
const documentReview=h('div',{});
const reviewQuestion=button('Review document question',()=>{if(!project.sources.length){notify('Add a document first.');return;}if(!prompt.value.trim()||needsClarification(prompt.value)){notify('Describe what you want: a summary, explanation, comparison, or draft.');return;}const destination=chosenProvider.value;const text=documentQuestion(browserQuestion(),project.sources);documentReview.replaceChildren(h('p',{text:'Review the exact text below before copying it for '+destination+'. Only paste it if you want that service to receive these excerpts.'}),h('pre',{text}),button('Copy excerpts for '+destination,()=>{if(native)native.copy(text);else void navigator.clipboard.writeText(text).then(()=>notify('Reviewed excerpts copied.')).catch(()=>notify('Clipboard is unavailable in this preview.'));documentReview.replaceChildren();}),button('Keep local',()=>{documentReview.replaceChildren();notify('Nothing copied. Your document remains local.');}));});
prompt.addEventListener('input',()=>documentReview.replaceChildren());chosenProvider.addEventListener('change',()=>documentReview.replaceChildren());
const format=h('select',{'aria-label':'Export format'},h('option',{value:'txt',text:'Plain text'}),h('option',{value:'md',text:'Markdown'}),h('option',{value:'html',text:'Formatted HTML'}));
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const captureDaily=async (text:string)=>{if(busy)throw Error('Busy with another task — nothing was saved. Try again when it finishes.');let failure:unknown;await run(async()=>{try{await save();const entries=await projectSummaries(),entry=entries.find(p=>p.name===dayName());const daily=entry?await getProject(entry.id):{...fresh(),name:dayName()};if(!daily)throw Error('Daily log could not open.');daily.draft=captureText(daily.draft,text);daily.updated=Date.now();await putProjects([daily]);const readBack=await getProject(daily.id);assertCaptureReadback(daily.draft,readBack?.draft);if(project.id===daily.id){project=daily;load();}}catch(e){failure=e;throw e;}});if(failure)throw failure;};
const quickNote=quickCapture(captureDaily,()=>!busy);
(window as unknown as {coucouQuickCapture:(value?:string)=>void}).coucouQuickCapture=value=>{if(!quickNote.open(value))notify('Finish the current operation, then use Quick note again.');};
const dashboard=createDashboard({current:()=>({...project,draft:draft.value,name:title.value}),allowed:()=>!busy,notify,list:()=>projectSummaries(),load:async id=>{const p=await getProject(id);if(!p)throw Error('Draft no longer exists.');return p;},read:s=>reader.open(s),write:()=>show('writing'),
 open:async(id,line)=>{await run(async()=>{await save();const p=await getProject(id);if(!p)throw Error('Draft no longer exists.');project=p;load();show('writing');if(line!==undefined)editor.reveal(draft.value.split('\n').slice(0,line).join('\n').length+(line?1:0));});},
 capture:captureDaily
});
const deskCompanion = createDeskCompanionView({
  onExit: () => show('home'),
  onSwitchView: (view) => show(view),
  onCaptureNote: (text) => { void captureDaily(text).then(() => notify('Note saved to today’s log.')).catch((e) => notify(String(e).replace(/^Error: /, ''))); },
  onUnknownCommand: (query) => routeVoiceQuestion(query),
  onHoldToTalkStart: () => {
    notify('Listening… Speak to AnF');
  },
  onHoldToTalkEnd: (transcript) => {
    const query = transcript?.trim();
    if (!query) return; // desk companion already said voice is unavailable
    // Known local commands (time, date, help, open a view, capture a note)
    // run on the phone; anything else routes onward honestly — paired PC
    // brain via /v1/ask, or Chat prefilled. No fake local LLM, no fake time.
    deskCompanion.handleStandaloneCommand(query);
  },
  onStop: () => stopLocalBrainAnswer(),
  onApprove: (id, approved) => {
    // Only claim the decision landed when the paired PC confirms it.
    if (!pairing.value.trim()) {
      notify('Not sent: no PC is paired, so the action was neither approved nor denied on your PC.');
      return;
    }
    notify('Sending your decision to your PC…');
    linkCall<{ ok: boolean }>('/v1/anf/approve', { id, approved })
      .then((res) => notify(res?.ok
        ? `Action ${approved ? 'approved' : 'denied'} on your PC.`
        : 'Your PC did not confirm the decision. Check the PC before relying on it.'))
      .catch((e) => notify('Decision not delivered (' + String(e).replace(/^Error: /, '') + '). The action was neither approved nor denied on your PC.'));
  },
  notify,
});
function boundedBrainHistory(){if(contextScope.value==='none')return[];const history=project.notes.slice(-6).map(n=>({role:(n.role==='You'?'user':'assistant') as 'user'|'assistant',text:Array.from(n.text).slice(-800).join('')})).filter(n=>n.text.trim());while(history.reduce((sum,n)=>sum+n.text.length,0)>1500)history.shift();return history;}
let deskSpeakTimer:ReturnType<typeof setTimeout>|undefined;
let brainUiEpoch=0;
function stopLocalBrainAnswer(){
  brainUiEpoch++;
  brainCancel('generate');
  if(deskSpeakTimer)clearTimeout(deskSpeakTimer);
  deskCompanion.setState('idle');
  brainStream.textContent='';
}
// Desk shows Speaking only when a verified local voice actually queued
// the reply, and always returns to idle: on a safety timer when spoken
// (native completion is not wired to Desk), immediately when speech was
// refused and the reply is text-only.
function deskReplyState(text:string,spoken:boolean,refused:boolean){
  if(deskSpeakTimer)clearTimeout(deskSpeakTimer);
  if(spoken){
    deskCompanion.setState('speaking',text.slice(0,600));
    deskSpeakTimer=setTimeout(()=>{deskCompanion.setState('idle');},Math.min(180000,Math.max(3000,text.length*75)));
  }else{
    deskCompanion.setState('idle',text.slice(0,600));
  }
  if(refused)notify(text+'\n\n(Not read aloud: no installed offline voice is available, so the reply stayed on this phone as text. Install a local voice in Android speech settings to hear replies.)');
  else notify(text);
}
function routeVoiceQuestion(query:string){
  const study=studyCommand(query);
  if(study){
    let sprint=loadSprint(localStorage);
    if(study==='start10'){sprint=emptySprint(10);saveSprint(localStorage,sprint);}
    if(study==='start15'){sprint=emptySprint(15);saveSprint(localStorage,sprint);}
    if(study==='done'){const d=currentDay(sprint);if(d){void completeDayWithProof(sprint,d,'Marked done by voice from Desk.',captureDaily,(next)=>saveSprint(localStorage,next)).then((result)=>{deskReplyState(result.ok?todayLine(result.state)+' Open Home for the lesson, practice, and journal question.':result.error!,false,false);});return;}}
    const line=study==='reset90'
      ? '90-day reset: life audit, vision, three tiny habits, one growth skill, an honest income goal, monthly focus, a daily page, and weekly proof. Open Home to fill it in and save it to today’s log.'
      : todayLine(sprint)+' Open Home for the lesson, practice, and journal question.';
    deskReplyState(line,false,false);return;
  }
  const request=++voiceGeneration;
  const status=brainStatus();const ready=brainAskModel(status);
  if(ready&&status?.state==='none'){
    deskCompanion.setState('thinking',ready.verified?'Thinking on this phone (offline)…':'Checking model SHA-256 on this phone before answering…');
    notify('Asking the phone brain: '+query);
    brainAsk(query,{modelId:ready.id,speakSentences:true,history:boundedBrainHistory(),onToken:(_text,soFar)=>deskCompanion.setState('thinking',soFar.slice(-180))})
      .then((reply)=>{deskReplyState(reply.text,reply.spoken===true,reply.speechRefused===true);refreshBrainPanel();})
      .catch((e)=>{if(e instanceof BrainStoppedError){refreshBrainPanel();return;}prompt.value=query;show('chat');autosave();refreshBrainPanel();notify('Phone brain did not answer ('+String(e).replace(/^Error: /,'')+'). Your question is ready in Chat.');});
    return;
  }
  if(brainCanUsePcFallback(status)&&pairing.value.trim()){
    const generation=pairingGeneration,view=viewGeneration,owner=project;
    const current=()=>request===voiceGeneration&&generation===pairingGeneration&&view===viewGeneration&&owner===project;

    deskCompanion.setState('thinking','Asking your PC…');
    notify('No phone model downloaded, so asking your PC: ' + query);
    linkCall<{text:string;notice:string}>('/v1/ask',{query,history:[],sources:[],memory:'',model:'fast',longResponse:false})
      .then((result)=>{if(!current())return;const reply=(result.text||'').trim();if(!reply)throw Error('Your PC sent an empty reply.');const outcome=speakSentence(reply.slice(0,1800));deskReplyState(reply,outcome.spoken,outcome.refused);})
      .catch((e)=>{if(!current()||e instanceof PairingChanged)return;prompt.value=query;show('chat');autosave();notify('PC brain did not answer (' + String(e).replace(/^Error: /,'') + '). Your question is ready in Chat — download the phone model there for offline answers, or copy it to a browser AI.');});
  }else{
    prompt.value=query;show('chat');autosave();refreshBrainPanel();
    const size=status?.models[0]?.sizeLabel||'2.49 GB';
    notify(brainCanUsePcFallback(status)?'No phone model is downloaded yet. Download the phone brain model in Chat ('+size+', one time, Wi-Fi recommended), or explicitly choose Ask my Windows PC.':'The phone brain cannot answer in its current state. Check its status in Chat. Your question stayed on this phone.');
    deskCompanion.setState('idle');
  }
}
const startHereBtn=(label:string,view:string,cls='')=>{const b=button(label,()=>show(view),cls);b.style.minHeight='48px';return b;};
const coreJourney=h('article',{class:'callout'},h('h1',{text:'Start here'}),h('p',{text:'Talk to AnF, chat offline with the phone brain, or connect your PC. The phone brain answers on this device once its model is downloaded in Chat; the panels below are your dashboard.'}),h('div',{class:'row'},startHereBtn('Talk to AnF','companion','primary'),startHereBtn('Chat','chat'),startHereBtn('Connect my PC','settings')),h('p',{class:'muted',text:'Chat answers offline with the downloaded phone model, or through your paired PC. Talk uses voice recognition only if this build provides it; if it does not, type in Chat instead.'}));
section('home','Home',coreJourney,homeWake.root,dashboard.root,button('Connect my devices',()=>show('settings')),button('AnF desk companion',()=>show('companion')));
section('companion','Desk',deskCompanion.root,deskWake.root);
section('documents','Documents',h('h1',{text:'Documents'}),h('p',{class:'muted',text:'Books (PDF, MOBI, AZW3, PRC, EPUB, FB2, CBZ, DjVu), documents (DOCX, ODT, HTML, Markdown, TXT, RTF), ZIP archives, audio and images. Up to four sources, 50 MB each (200 MB audio); 600 PDF pages and 2 MB of extracted text. DRM-protected books and scanned PDFs are refused honestly in this edition; image receipts show a preview with metadata (no OCR here), audio receipts are metadata/chapters with a player (no transcript yet), and DjVu reads only a plain text layer — compressed-text DjVu gets a metadata-only receipt.'}),file,documentMedia,libraryControls(sourceList),sourceList,webResearch);
let nativeMedia:ReturnType<typeof nativeMediaPanel>|undefined;
let nativeMusic:ReturnType<typeof createNativeMusicPlayer>|undefined;
const musicHub=createMusicHub({notify,beforePlay:async()=>{audioStudio.stop();audioStudio.hideDock();nativeMusic?.suspend();await spotubeRequest('pause');await nativeMedia?.suspend();}});
const audioStudio=createAudioStudio(notify,async(name,blob)=>{if(!native?.exportAudio)throw Error('Audio export requires the updated Android app.');const bytes=new Uint8Array(await blob.arrayBuffer());let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));native.exportAudio(name,btoa(text));},undefined,async()=>{musicHub.suspend();nativeMusic?.suspend();await spotubeRequest('pause');await nativeMedia?.suspend();},undefined,exportText);
if(native?.mediaRequest){nativeMedia=nativeMediaPanel(audioStudio.tracks,audioStudio.repeat,async()=>{musicHub.suspend();audioStudio.stop();audioStudio.hideDock();nativeMusic?.suspend();await spotubeRequest('pause');},notify);audioStudio.root.append(nativeMedia.root);}
if(native?.mediaRequest){musicHub.root.append(phoneMusicPanel(async()=>{musicHub.suspend();audioStudio.stop();audioStudio.hideDock();nativeMusic?.suspend();await spotubeRequest('pause');},notify).root);}
if(spotubeAvailable()){
 nativeMusic=createNativeMusicPlayer({request:spotubeRequest,notify,beforePlay:async()=>{musicHub.suspend();audioStudio.stop();audioStudio.hideDock();await nativeMedia?.suspend();},open:async()=>{show('music');await spotubeRequest('open');}});
 musicHub.root.querySelector('.music-heading')!.append(button('Open Spotube',()=>void nativeMusic!.open()));
}
if(!spotubeAvailable()){musicHub.root.prepend(h('p',{class:'muted',text:'Spotube streaming is not available in this build — no fake catalogue is shown. Music on this phone and imported local tracks below play offline; online search only returns what its sources allow.'}));}
musicHub.root.querySelector('.music-heading')!.append(button('Open Spotify',()=>{musicHub.suspend();audioStudio.stop();audioStudio.hideDock();nativeMusic?.suspend();void spotubeRequest('pause').catch(()=>{});void nativeMedia?.suspend();if(native?.openSpotify)native.openSpotify();else notify('Open Spotify from the installed Android app.');}));
section('music','Music Hub',musicHub.root);
section('audio','Audio Studio',audioStudio.root);
section('writing','Writing',h('h1',{text:'Writing'}),h('p',{class:'muted',text:'Write freely. Preview your formatting and keep every draft local.'}),editor.root,h('div',{class:'row'},format,button('Export writing',()=>{if(!draft.value.trim()){notify('Write something first.');return;}const ext=format.value;let text=draft.value;const mime=ext==='html'?'text/html':ext==='md'?'text/markdown':'text/plain';if(ext==='html'){const preview=renderWriting(draft.value);text='<!doctype html><meta charset="utf-8"><title>'+escape(title.value)+'</title><body>'+ (preview?.innerHTML||'<pre>'+escape(text)+'</pre>')+'</body>';}exportText('AnF-writing.'+ext,text,mime);},'primary')),h('div',{class:'row'},button('Read aloud',()=>native?native.speak(draft.value):notify('Read-aloud is available in the Android app.')),button('Stop reading',()=>native?.stopSpeaking())));

const brainStatusText=h('p',{role:'status',text:'Checking the phone brain…'});
const brainProgressText=h('p',{class:'muted',role:'status',text:''});
const brainBar=h('progress',{'aria-label':'Phone model download progress',max:100,value:0,hidden:true,style:'width:100%;height:10px;margin:6px 0'});
const brainLicenceText=h('p',{class:'muted',text:''});
const brainBenchmarkText=h('p',{class:'muted',text:''});
const brainStream=h('pre',{class:'muted','aria-label':'Phone brain reply as it streams',text:''});
const brainModelSelect=h('select',{'aria-label':'Phone brain model'});
const brainSpeak=h('input',{type:'checkbox','aria-label':'Read the phone brain reply aloud sentence by sentence'});
let brainBusy=false;
let brainModelChosen=false;
let brainPoll:ReturnType<typeof setTimeout>|undefined;
brainModelSelect.addEventListener('change',()=>{brainModelChosen=true;refreshBrainPanel();});
function refreshBrainPanel(){
  const status=brainStatus();
  if(!status){brainStatusText.textContent='Phone brain unavailable in this build. Install the updated Android app to download a model and chat offline.';brainBenchmarkText.textContent='';brainDownloadBtn.disabled=true;brainDeleteBtn.disabled=true;return;}
  if(!status.available){brainStatusText.textContent=status.unavailableReason||'Phone brain unavailable on this device.';brainDownloadBtn.disabled=true;brainDeleteBtn.disabled=true;return;}
  // Native state is the truth after a page reload orphaned an operation:
  // its buttons stay disabled and the panel keeps polling until it ends.
  const nativeBusy=status.state!=='none';
  brainDownloadBtn.disabled=busy||brainBusy||nativeBusy;brainDeleteBtn.disabled=busy||brainBusy||nativeBusy;
  if(brainPoll)clearTimeout(brainPoll);
  if(nativeBusy&&!brainBusy)brainPoll=setTimeout(refreshBrainPanel,3000);
  const chosen=brainModelSelect.value;
  brainModelSelect.replaceChildren(...status.models.map(m=>h('option',{value:m.id,text:m.label+' · '+m.sizeLabel+(m.downloaded?(m.verified?' · downloaded':' · downloaded, unverified'):m.damaged?' · damaged — repair':m.partialBytes?' · partly downloaded':'' )+(!modelFitsPhone(status,m)?' · not supported on this phone':'')})));
  if(status.models.some(m=>m.id===chosen))brainModelSelect.value=chosen;
  else if(brainModelChosen)brainModelSelect.selectedIndex=-1;
  const candidate=brainAskModel(status);
  // Until the user picks a model themselves, preselect the one that can
  // actually answer (e.g. only the 1B fallback is downloaded).
  if(candidate&&!brainModelChosen)brainModelSelect.value=candidate.id;
  const lowRam=status.totalMemMb!==undefined&&status.totalMemMb>0&&status.totalMemMb<7000;
  if(!candidate&&lowRam&&!brainModelChosen){const pick=lowRamPreselect(status.totalMemMb,status.models.map(m=>m.id));if(pick)brainModelSelect.value=pick;}
  const selected=status.models.find(m=>m.id===brainModelSelect.value);
  if(!selected||!modelFitsPhone(status,selected))brainDownloadBtn.disabled=true;
  if(selected&&!brainBusy){
   brainDownloadBtn.textContent=selected.downloaded&&selected.verified?'Model ready'
    :selected.partialBytes>0||selected.damaged?'Resume download ('+selected.sizeLabel+')'
    :'Download model ('+selected.sizeLabel+')';
   brainLicenceText.textContent='Licence: '+(selected.licence||'see model terms')+'. One tap downloads inside AnF — you are never sent to Hugging Face or a browser. Pause keeps what arrived; Resume continues it. If the phone cannot hold the model, AnF says so before downloading.';
  }
  const availableSelection=brainModelChosen
    ? (selected?.downloaded&&!selected.damaged&&modelFitsPhone(status,selected)?selected:null)
    : candidate;
  const ready=availableSelection?.verified?availableSelection:null;
  brainStatusText.textContent=(nativeBusy
    ? 'Phone brain busy: '+status.state+' in progress. Stop / cancel ends it; a partial download is kept for resume.'
    : ready
    ? 'Ready offline: '+ready.label+' is downloaded and SHA-256 verified. Answers run on this phone (ctx '+status.contextTokens+', '+status.threads+' threads). No internet or PC needed.'
    : availableSelection
    ? 'Awaiting verification: '+availableSelection.label+' is size-complete. Ask phone brain checks SHA-256 locally before answering; if verification fails, use Download to repair it.'
    : brainModelChosen
    ? 'Selected model is not usable yet. Check its download, damage and device requirements, or choose another model.'
    : status.models.some(m=>m.downloaded)
    ? 'No usable local model: the downloaded model is damaged, unsupported or does not meet the RAM floor. Check model status.'
    : status.models.some(m=>m.damaged||m.partialBytes>0)
    ? 'No complete usable model yet. Repair the damaged file or resume the partial download.'
    : !status.models.some(m=>modelFitsPhone(status,m))
    ? 'No supported model meets the device requirements.'
    : 'No model downloaded yet, so the phone brain cannot answer. Download one below (one time, Wi-Fi recommended); after that it answers fully offline.')
     +lowRamAdvice(status.totalMemMb);
  brainBenchmarkText.textContent=benchmarkLine(status.benchmark);
}
const brainDownloadBtn=button('Download model',()=>{
  if(brainBusy)return;const modelId=brainModelSelect.value;if(!modelId)return;
  const status=brainStatus();const selected=status?.models.find(m=>m.id===modelId);
  if(!status?.available||status.state!=='none'||!selected||!modelFitsPhone(status,selected)){notify('Check the selected model and phone status before downloading.');refreshBrainPanel();return;}
  brainBusy=true;brainDownloadBtn.disabled=true;brainProgressText.textContent='Starting download…';
  brainDownload(modelId,(percent,done,total,phase)=>{brainBar.hidden=false;brainBar.value=percent;brainProgressText.textContent=phase==='verifying'?'Download complete. Verifying the model SHA-256 before it can be used…':'Downloading in AnF: '+percent+'% ('+(done/1e6).toFixed(0)+' of '+(total/1e6).toFixed(0)+' MB). You can leave this screen; Pause keeps what arrived and Resume continues it.';})
    .then((receipt)=>{const verified=receipt?.models?.find(m=>m.id===modelId&&m.downloaded===true&&m.verified===true&&m.damaged===false);
      if(!receipt?.available||!verified||!modelFitsPhone(receipt,verified))throw Error('The selected model is not confirmed ready. Check its status before asking.');
      brainProgressText.textContent='Model downloaded and SHA-256 verified. The phone brain can now answer offline.';notify('Phone model ready. Ask the phone brain below.');})
    .catch((e)=>{brainProgressText.textContent=String(e).replace(/^Error: /,'');notify(brainProgressText.textContent);})
    .finally(()=>{brainBusy=false;refreshBrainPanel();});
},'primary');
const brainStopBtn=button('Pause / stop',()=>{if(busy)stopLocalBrainAnswer();else{stopLocalBrainAnswer();brainCancel('download');}notify('Pause requested. What arrived is kept — tap Resume download to continue.');});
brainStopBtn.dataset.keepEnabled='1';
const brainDeleteBtn=button('Delete model',()=>{if(brainBusy)return;const modelId=brainModelSelect.value;if(!modelId)return;const state=brainStatus()?.state;if(state&&state!=='none'){notify('Phone brain busy: '+state+' in progress. Stop it first.');refreshBrainPanel();return;}brainBusy=true;brainDeleteBtn.disabled=true;brainDelete(modelId).then(()=>{brainModelChosen=false;notify('Model deleted from this phone.');}).catch((e)=>notify(String(e).replace(/^Error: /,''))).finally(()=>{brainBusy=false;refreshBrainPanel();});});
const brainPanel=h('article',{class:'callout'},h('h2',{text:'Phone brain (offline AI)'}),brainStatusText,brainModelSelect,
  h('div',{class:'row'},brainDownloadBtn,brainStopBtn,brainDeleteBtn),
  brainBar,brainProgressText,brainLicenceText,brainBenchmarkText,
  h('p',{class:'muted',text:'Models run on this phone through llama.cpp. Gemma 3 4B (2.49 GB) is the recommended default; Qwen3 1.7B (1.28 GB) is about half the size and may be faster; speed and Spanish quality on this phone are not verified; Gemma 3 1B is the smallest fallback. Tapping Download fetches the selected model from Hugging Face (the bartowski GGUF mirror, pinned revision) — Hugging Face sees that connection. Downloading a Gemma model means accepting the Gemma Terms of Use (ai.google.dev/gemma/terms); Qwen3 is Apache-2.0 licensed. The file is checked against a pinned SHA-256 when it arrives and again before first load; an unchanged verified file is not re-hashed on every answer. A damaged file is refused and Download repairs it. After the download, answers need no internet and nothing is sent anywhere.'}));
const askPhone=button('Ask phone brain (offline)',()=>void run(async()=>{
  const query=prompt.value.trim();if(!query||needsClarification(query))throw Error('Describe the task, audience or purpose first.');
  const status=brainStatus();const ready=brainAskModel(status);
  if(status?.state!=='none')throw Error('Phone brain unavailable or busy. Check its status before asking.');
  if(!ready){refreshBrainPanel();throw Error('No usable local model. Check the Phone brain status in Chat. Your question stayed on this phone.');}
  const selected=status?.models.find(m=>m.id===brainModelSelect.value);
  if(brainModelChosen&&!selected)throw Error('Selected model is no longer available. Choose a model above.');
  if(selected&&(!selected.downloaded||selected.damaged||!status||!modelFitsPhone(status,selected)))throw Error(selected.label+' is selected but is not usable on this phone. Choose '+ready.label+' instead.');
  const model=selected?.downloaded?selected:ready;
  if(project.notes.length>998)throw Error('Export this conversation and start a new one before adding more messages.');
  const epoch=brainUiEpoch;await save();if(epoch!==brainUiEpoch)throw new BrainStoppedError();brainStream.textContent='';notify(model.verified?'Phone brain thinking offline ('+model.label+')…':'Checking SHA-256 locally before answering ('+model.label+')…');
  const boundedHistory=boundedBrainHistory();
  let reply:Awaited<ReturnType<typeof brainAsk>>;
  try{reply=await brainAsk(query,{modelId:model.id,history:boundedHistory,speakSentences:brainSpeak.checked,onToken:(_text,soFar)=>{brainStream.textContent=soFar;}});}finally{refreshBrainPanel();}
  if(epoch!==brainUiEpoch)throw new BrainStoppedError();
  project.notes.push({role:'You',text:query},{role:'Phone offline AI',text:reply.text});
  const merged=mergeReply(draft.value,reply.text,replyPlacement.value);draft.value=merged.draft;renderNotes();editor.refresh(project.id);await save();refreshBrainPanel();
  notify('Answered offline on this phone. '+benchmarkLine(reply.benchmark)+(merged.full?' Reply saved in History; writing is full.':'')+(reply.speechRefused?' Not read aloud: no installed offline voice is available, so the reply stayed as text. Install a local voice in Android speech settings to hear replies.':''));
},true),'primary');
refreshBrainPanel();
const askPC=button('Ask my Windows PC',()=>void run(async()=>{
  const generation=pairingGeneration,owner=project;
  const query=prompt.value.trim();if(!query||needsClarification(query))throw Error('Describe the task, audience or purpose first.');
  if(!pairing.value.trim())throw Error('Connect to Windows in Settings first.');
  if(new TextEncoder().encode(query).length>10000)throw Error('The local model accepts questions up to 10,000 bytes. Attach longer background material as a document.');
  if(project.notes.length>998)throw Error('Export this conversation and start a new one before adding more messages.');
  await save();requirePairing(generation);if(owner!==project)throw new PairingChanged('Conversation changed');notify('Your PC is thinking locally. Long replies can take several minutes; keep both apps open.');
  const recent=project.notes.slice(-10).map(n=>({role:n.role==='You'?'user':'assistant',content:[{text:Array.from(n.text).slice(-1000).join('')}]}));
  const result=await linkCall<{text:string;notice:string}>('/v1/ask',{query,history:contextScope.value==='none'?[]:recent,sources:!syncDocuments.checked||contextScope.value==='none'?[]:contextScope.value==='draft'?[{name:title.value||'Active draft',text:draft.value,pages:[],path:null}]:(contextScope.value==='document'?project.sources.slice(0,1):project.sources).map(s=>({...s,pages:s.pages||[],path:null})),memory:utf8Prefix(project.sync?.memory||'',12000),model:project.sync?.model==='balanced'?'balanced':'fast',longResponse:responseLength.value==='long'});
  requirePairing(generation);if(owner!==project)throw new PairingChanged('Conversation changed');
  if(!result.text||new TextEncoder().encode(result.text).length>200000)throw Error('Reply could not be saved because it exceeds the conversation limit.');
  project.notes.push({role:'You',text:query},{role:'PC offline AI',text:result.text});
  const merged=mergeReply(draft.value,result.text,replyPlacement.value);draft.value=merged.draft;renderNotes();editor.refresh(project.id);await save();requirePairing(generation);notify(result.notice+(merged.full?' Reply saved in History; writing is full.':''));
},false,true));
section('chat','Chat',workflowButtons(()=>({sources:project.sources,draft:draft.value}),(text,scope)=>{if(scope==='none'&&!syncDocuments.checked)throw Error('Enable document-text sharing in Settings before preparing highlights for your paired PC.');prompt.value=text;contextScope.value=scope;documentReview.replaceChildren();autosave();},notify,()=>!busy),h('h1',{text:'Chat'}),h('article',{class:'callout'},h('p',{text:'Ask the phone brain for a fully offline reply once its model is downloaded below, ask your paired Windows PC, or copy a question to a browser AI and paste the reply back.'})),h('p',{class:'muted',text:'These buttons open your existing browser accounts. AnF does not read their replies or bypass their limits. Nothing from your documents is sent automatically.'}),followupHost,contextScope,prompt,responseLength,brainPanel,h('article',{class:'callout'},askPhone,h('label',{},brainSpeak,' Read the reply aloud sentence by sentence'),brainStream,h('p',{class:'muted',text:'Runs the selected downloaded model on this phone. The model itself remembers nothing between answers: each ask re-sends only the last few messages of this conversation (up to 6, documents and draft are not included), so older context is forgotten. Your question stays on the device; nothing is sent anywhere.'})),h('article',{class:'callout'},askPC,h('p',{class:'muted',text:'Uses the offline model saved for this conversation on your PC. The default is Fast. Questions and recent chat go to that PC; document text is included only when enabled in Android Settings. Windows stays awake while answering.'})),h('div',{class:'row'},button('Save question',()=>void run(async()=>{if(!prompt.value.trim())return;if(needsClarification(prompt.value)){notify('What would you like: a summary, explanation, comparison, or draft? Add the audience or purpose.');return;}if(project.notes.length>=1000)throw Error('This conversation has 1,000 messages. Export it and start a new conversation.');project.notes.push({role:'You',text:prompt.value});if(project.name==='New conversation')title.value=prompt.value.slice(0,60);renderNotes();await save();})),button('Copy question',()=>{if(native)native.copy(browserQuestion());else void navigator.clipboard.writeText(browserQuestion()).then(()=>notify('Question copied.')).catch(()=>notify('Clipboard is unavailable. Select and copy the question manually.'));})),button('Continue to next part',()=>{replyPlacement.value='append';prompt.value='Continue with the next part, picking up from your previous answer without repeating it.';autosave();notify('Choose Ask phone brain (offline), Ask my Windows PC, or copy this question into the same browser conversation. The next reply will append to your writing.');}),h('div',{class:'providers'},...['chatgpt','gemini','claude','notebooklm'].map(id=>button(({chatgpt:'ChatGPT',gemini:'Gemini',claude:'Claude',notebooklm:'NotebookLM'} as Record<string,string>)[id],()=>{if(native)native.openProvider(id);else notify('Browser account links open from the Android app.');}))),h('article',{class:'callout'},h('h2',{text:'Ask about your documents'}),h('p',{class:'muted',text:'Review a small selection of matching excerpts before copying them. Full documents are never sent automatically.'}),chosenProvider,reviewQuestion,documentReview),notes,reply,replyPlacement,button('Save pasted reply',()=>void run(async()=>{if(!reply.value.trim())return;if(project.notes.length>=1000)throw Error('This conversation has 1,000 messages. Export it and start a new conversation.');project.notes.push({role:'Browser reply',text:reply.value});const merged=mergeReply(draft.value,reply.value,replyPlacement.value);draft.value=merged.draft;editor.refresh(project.id);reply.value='';renderNotes();await save();if(merged.full)notify('Reply saved in history. Writing is full; export it or start a new conversation.');})));
const appearance=h('select',{'aria-label':'Appearance'},h('option',{value:'dark',text:'Dark'}),h('option',{value:'light',text:'Light'}),h('option',{value:'system',text:'Follow device'}));appearance.value=localStorage.getItem('appearance')||'system';document.documentElement.dataset.theme=appearance.value;appearance.addEventListener('change',()=>{document.documentElement.dataset.theme=appearance.value;localStorage.setItem('appearance',appearance.value);});
void restoreTheme().then(()=>restoreFont()); // marketplace theme + font compose; font last
const restore=h('input',{type:'file',accept:'.json,.anfpack','aria-label':'Restore a AnF backup'});
restore.addEventListener('change',()=>void run(async()=>{try{const f=restore.files?.[0];if(!f)return;if(f.size>16_000_000)throw Error('Backup must be under 16 MB.');const text=await f.text();const parsed=JSON.parse(text);const value=parsed?.kind==='coucoupack'?await decryptPack(text,prompt('Passphrase for this backup')||''):parsed;const valid=restoreEitherHost(value,()=>crypto.randomUUID());await save();await repository.put(valid);notify(`Restored ${valid.length} conversations as new copies.`);}finally{restore.value='';}}));
const pairing=h('textarea',{'aria-label':'Windows pairing code',placeholder:'Paste the code from Windows Settings → Connect Android over Wi-Fi',autocomplete:'off',spellcheck:false});
pairingAccess.add(pairing);
const connectionStatus=h('p',{class:'muted',role:'status',text:'Connection not checked. Your pairing code stays only in memory.'});
const lastSync=h('p',{class:'muted'});
function showLastSync(){let stamp='';try{stamp=localStorage.getItem('coucou-last-sync')||'';}catch{}const time=Number(stamp);lastSync.textContent=time&&Number.isFinite(time)?'Last completed sync on this device: '+new Date(time).toLocaleString():'No completed sync on this device yet.';}
showLastSync();pairing.addEventListener('input',()=>{invalidatePairing();connectionStatus.textContent='Code changed. Check the connection before syncing.';});
const syncDocuments=h('input',{type:'checkbox','aria-label':'Include document text when syncing'});
let linkSequence=0;const linkPending=new Map<string,{generation:number;resolve:(v:any)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
function invalidatePairing(){
  pairingGeneration++;voiceGeneration++;
  for(const pending of linkPending.values()){clearTimeout(pending.timer);pending.reject(new PairingChanged('Pairing changed'));}
  linkPending.clear();
  deskCompanion.dismissApproval();deskCompanion.setConnected(false);deskCompanion.setState('idle');
}
window.linkResult=(id,value,error)=>{
  const pending=linkPending.get(id);if(!pending)return;clearTimeout(pending.timer);linkPending.delete(id);
  if(pending.generation!==pairingGeneration){pending.reject(new PairingChanged('Pairing changed'));return;}
  try{if(error)throw Error(error);const result=JSON.parse(value);if(result.error)throw Error(result.error);connectionStatus.textContent='PC responded at '+new Date().toLocaleTimeString()+'.';deskCompanion.setConnected(true);pending.resolve(result.ok);}
  catch(e){connectionStatus.textContent='Connection needs attention. Check the message below.';deskCompanion.setConnected(false);pending.reject(e instanceof Error?e:Error(String(e)));}
};
function linkCall<T>(path:string,value:unknown):Promise<T>{return new Promise((resolve,reject)=>{
  if(!native){reject(Error('Install the Android app to connect to Windows.'));return;}
  const generation=pairingGeneration,id=String(++linkSequence);
  const timer=setTimeout(()=>{
    const pending=linkPending.get(id);if(!pending)return;linkPending.delete(id);
    if(generation!==pairingGeneration){reject(new PairingChanged('Pairing changed'));return;}
    connectionStatus.textContent='Connection timed out. Check Windows sharing and Wi-Fi.';deskCompanion.setConnected(false);reject(Error('Connection timed out. Keep Windows awake and sharing, then try Sync now again.'));
  },path==='/v1/ask'?940000:45000);
  linkPending.set(id,{generation,resolve,reject,timer});
  try{native.linkRequest(id,pairing.value.trim(),path,JSON.stringify(value));}
  catch(e){clearTimeout(timer);linkPending.delete(id);reject(e instanceof Error?e:Error(String(e)));}
});}
async function syncCompanionState():Promise<void>{
  const generation=pairingGeneration;
  if(!pairing.value.trim()){deskCompanion.setConnected(false);return;}
  try{
    const res=await linkCall<{state:'off'|'idle'|'listening'|'thinking'|'speaking'|'alert';line?:string;level?:number;pendingApproval?:{id:string;action:string;summary:string}|null}>('/v1/anf/state',{});
    if(generation!==pairingGeneration)return;
    deskCompanion.setConnected(true);
    if(res?.state)deskCompanion.setState(res.state,res.line);
    if(typeof res?.level==='number')deskCompanion.setLevel(res.level);
    if(res?.pendingApproval)deskCompanion.showApprovalRequest(res.pendingApproval);
    else deskCompanion.dismissApproval();
  }catch{if(generation===pairingGeneration)deskCompanion.setConnected(false);}
}
async function putProjects(items:Project[]){await repository.put(items);}
async function syncNow(){
  const generation=pairingGeneration;
  await save();requirePairing(generation);const documents=syncDocuments.checked;const currentId=project.id;let count=0,conflicts=0;
  const list=await projectSummaries();requirePairing(generation);if(list.length>200)throw Error('Sync supports up to 200 conversations. Export older work first.');
  // Confirm the host before assigning persistent identities. Each identity is saved before sending.
  const capabilities=await linkCall<{features?:string[]}>('/v1/list',{});requirePairing(generation);if(documents&&!capabilities.features?.includes('reading-v1'))throw Error('Update Windows to 0.1.14 or later before syncing documents and reading notes. Chat-only sync is still available.');const seen=new Set<string>();let local=list;const skipped:string[]=[];
  try{
    for(const entry of list){
      const original=await getProject(entry.id);requirePairing(generation);if(!original)throw Error('A conversation could not be opened. Retry the sync.');
      connectionStatus.textContent='Syncing '+(count+1)+' of '+list.length+' saved Android conversations…';notify('Syncing '+original.name+'…');
      if(!original.sync){original.sync={id:newSyncId(),title:'My document',memory:'',model:'fast'};await putProjects([original]);requirePairing(generation);}
      let result:Snapshot&{conflict:boolean;other:Snapshot|null};
      try{result=await linkCall<Snapshot&{conflict:boolean;other:Snapshot|null}>('/v1/sync',{readerVersion:1,documents,project:toWire(original,documents),base:original.sync[documents?'documents':'chat']});}
      catch(e){requirePairing(generation);if(syncFailureKind(e)==='skip'){skipped.push(original.name);continue;}throw e;}
      requirePairing(generation);const received=fromWire(result,original,documents,()=>crypto.randomUUID());const changes=[received];
      local=local.filter(p=>p.id!==received.id);local.push(summary(received));seen.add(received.sync!.id);
      if(result.other){const found=local.find(p=>p.syncId===result.other!.project.id);const previous=found?await getProject(found.id):undefined;requirePairing(generation);const other=fromWire(result.other,previous,documents,()=>crypto.randomUUID());changes.push(other);local=local.filter(p=>p.id!==other.id);local.push(summary(other));seen.add(other.sync!.id);}
      await putProjects(changes);requirePairing(generation);count++;if(result.conflict)conflicts++;
    }
    const remote=await linkCall<{entries:{id:string}[]}>('/v1/list',{});requirePairing(generation);
    for(const entry of remote.entries){if(seen.has(entry.id))continue;const incoming=await linkCall<Snapshot>('/v1/pull',{id:entry.id,documents});requirePairing(generation);const found=local.find(p=>p.syncId===entry.id);const previous=found?await getProject(found.id):undefined;requirePairing(generation);const received=fromWire(incoming,previous,documents,()=>crypto.randomUUID());await putProjects([received]);requirePairing(generation);count++;}
  }catch(e){if(generation===pairingGeneration)connectionStatus.textContent='Sync stopped after '+count+' exchanges. Previously saved conversations are retained.';throw e;}finally{if(generation===pairingGeneration){const latest=await getProject(currentId);if(generation===pairingGeneration&&project.id===currentId&&latest){project=latest;load();}}}
  requirePairing(generation);
  try{localStorage.setItem('coucou-last-sync',String(Date.now()));}catch{}showLastSync();connectionStatus.textContent='Sync completed. You can continue on either device.';
  notify('Synced '+count+' conversations. '+(conflicts?conflicts+' conflicting versions kept as separate copies.':'Saved conversations exchanged.')+(documents?' Document text included.':' Document text stayed on each device.')+(skipped.length?' Skipped on this phone until shortened: '+skipped.join(', ')+'.':''));
}
const forgetPairing=button('Forget pairing code',()=>{pairing.value='';invalidatePairing();connectionStatus.textContent='Pairing code forgotten. Connection not checked.';notify('Pairing code removed from this device. Stop sharing on Windows to revoke access.');});
pairingAccess.add(forgetPairing);
const connection=h('article',{class:'callout connection-card'},h('h2',{text:'Connect to Windows'}),h('p',{text:'On the same private Wi-Fi, start sharing in Windows Settings, then paste the pairing code below.'}),pairing,connectionStatus,button('Check connection',()=>void run(async()=>{const generation=pairingGeneration;if(!pairing.value.trim())throw Error('Paste the pairing code from Windows first.');const result=await linkCall<{entries:unknown[]}>('/v1/list',{});requirePairing(generation);deskCompanion.setConnected(true);notify('Connected securely. '+result.entries.length+' saved Windows conversations available. Nothing has been synced yet.');},false,true)),lastSync,h('label',{},syncDocuments,' Include document text and reading notes'),h('p',{class:'muted',text:'Optional: exchange extracted document text, bookmarks and reading notes with your PC. Original files and API keys stay on their devices. Keep the pairing code private.'}),button('Sync now',()=>void run(syncNow,false,true),'primary'),forgetPairing,h('p',{class:'muted',text:'Press Sync now when switching devices. Windows must stay awake. Sharing stops when AnF exits; start it again for a new code. If both versions changed, both are kept in History. Export a backup for long-term safekeeping.'}));
const backups=backupTools({allowed:()=>!busy,collect:async every=>{await save();return{kind:'coucou-mobile-backup',version:1,projects:every?await all():[collect()]};},export:async text=>exportText('AnF-backup.anfpack',text,'application/octet-stream'),restore:async value=>{const valid=restoreEitherHost(value,()=>crypto.randomUUID());await save();await putProjects(valid);return valid.length;}});
const vault=vaultPanel({platform:'android',allowed:()=>!busy,status:repository.status,enable:async()=>{let result:Awaited<ReturnType<typeof repository.enable>>|undefined;await run(async()=>{await save();result=await repository.enable();});if(!result)throw Error('Migration did not complete. See the workspace status.');return result;},key:()=>vaultCall<string>('recovery'),recover:key=>vaultCall<void>('recover',{key}),export:async text=>exportText('AnF-recovery.anfpack',text,'application/octet-stream')});
let snapshotOwner='';
const versions=snapshotPanel({allowed:()=>!busy,list:async()=>{snapshotOwner=project.id;return{title:project.name,versions:await vaultCall<SavedVersion[]>('versions',{id:snapshotOwner})};},restore:async seq=>{const old=await vaultCall<Project>('version',{id:snapshotOwner,seq});const valid=restoreInPlace(old);await repository.put([valid]);if(project.id===valid.id){project=valid;load();}}});
// Account sync (same account, many devices): notes, settings, tasks and
// model catalogue choices, end-to-end encrypted. Model files never sync.
const accountSettingsKeys=['appearance','anf-reader-style','anf-reader-bionic','anf-reader-zen','anf-reader-voice','anf-reader-rate','anf-reader-pitch','anf-vis-mode','anf-music-theme','anf-keep-island-open'];
const accountPanel=accountSyncPanel({
  namespace:'anf',appLabel:'AnF',notify,
  scopeNote:'Syncs your notes (conversation names and writing), settings, tasks (the quick-capture scratchpad) and model catalogue choices.',
  extraNote:(el:any)=>el('p',{text:'Model files are never synced — only which catalogue model you chose. Each device downloads its own copy.'}),
  collect:async(engine:any)=>{
    await save();
    const records:Record<string,unknown>={};
    const settings:Record<string,string>={};
    for(const key of accountSettingsKeys){const value=localStorage.getItem(key);if(value!==null)settings[key]=value;}
    records['settings']=settings;
    records['model-choices']={phoneBrainModel:brainModelSelect.value||null};
    records['tasks']={scratchpad:localStorage.getItem('coucou-quick-capture')||''};
    const projects=await all();
    for(const item of projects)records['note:'+item.id]={name:item.name,draft:item.draft,updated:item.updated};
    const known=engine.records.filter((r:any)=>!r.tombstone).map((r:any)=>r.id);
    return{records,remove:known.filter((id:string)=>!(id in records))};
  },
  apply:async(decrypted:Record<string,any>)=>{
    let notes=0;
    const settings=decrypted['settings'];
    if(settings&&typeof settings==='object'){
      for(const key of accountSettingsKeys){
        if(typeof settings[key]==='string')localStorage.setItem(key,settings[key]);
      }
      if(typeof settings['appearance']==='string'){appearance.value=settings['appearance'];document.documentElement.dataset.theme=settings['appearance'];}
    }
    const modelChoice=decrypted['model-choices']?.phoneBrainModel;
    if(typeof modelChoice==='string'&&[...brainModelSelect.options].some(option=>option.value===modelChoice)){
      brainModelSelect.value=modelChoice;brainModelChosen=true;
    }
    if(typeof decrypted['tasks']?.scratchpad==='string')localStorage.setItem('coucou-quick-capture',decrypted['tasks'].scratchpad);
    const incoming:Project[]=[];
    for(const[id,value]of Object.entries(decrypted)){
      if(!id.startsWith('note:')||!value||typeof value!=='object')continue;
      const projectId=id.slice('note:'.length);
      const existing=await getProject(projectId);
      incoming.push(existing
        ?{...existing,name:String(value.name||existing.name),draft:String(value.draft??existing.draft),updated:Number(value.updated)||existing.updated}
        :{id:projectId,name:String(value.name||'Synced note'),prompt:'',draft:String(value.draft||''),notes:[],sources:[],updated:Number(value.updated)||Date.now()});
      notes++;
    }
    if(incoming.length){
      await putProjects(incoming);
      const current=incoming.find(item=>item.id===project.id);
      if(current){project=current;load();}
      void refreshHistory();
    }
    return 'Applied '+notes+' synced note(s), settings, tasks and model choice on this device.';
  },
});
section('settings','Settings',connection,accountPanel.root,vault,versions,backups,h('h1',{text:'Settings'}),h('h2',{text:'Appearance'}),appearance,marketplacePanel(),h('h2',{text:'Your data'}),h('p',{text:'Conversations are saved only on this device. Export a backup before changing devices or uninstalling. Use Sync now above to exchange saved conversations with Windows.'}),button('Export this conversation',()=>void run(async()=>{await save();const password=prompt('Passphrase for this export (at least 12 characters). AnF cannot recover it.');if(!password)return;exportText('AnF-backup.anfpack',await encryptPack({kind:'coucou-mobile-backup',version:1,projects:[collect()]},password),'application/octet-stream');})),button('Export all conversations',()=>void run(async()=>{await save();const password=prompt('Passphrase for this export (at least 12 characters). AnF cannot recover it.');if(!password)return;exportText('AnF-backup.anfpack',await encryptPack({kind:'coucou-mobile-backup',version:1,projects:await all()},password),'application/octet-stream');})),h('label',{text:'Restore a backup as new copies'},restore),h('h2',{text:androidVersionLabel()}),h('p',{class:'muted',text:'No advertising or analytics. Device read-aloud voices may need installed language data. Browser AI services have their own accounts and terms.'}));
drawer.append(h('div',{class:'row'},h('h2',{text:'Your conversations'}),button('Close',()=>drawer.hidden=true)),search,button('＋ New conversation',()=>void run(async()=>{await save();project=fresh();load(false);await save();drawer.hidden=true;show('home');}),'primary'),historyList);
const studio=createStudio({list:()=>projectSummaries(),load:async id=>{const p=await getProject(id);if(!p)throw Error('Note not found.');return p;},current:()=>collect(),allowed:()=>!busy,view:show,
 open:async id=>{await run(async()=>{await save();const p=await getProject(id);if(!p)throw Error('Note not found.');project=p;load();show('writing');});},append:text=>{draft.value=appendDraft(draft.value,text);editor.refresh(project.id);autosave();},health:()=>connectionStatus.textContent+'\n'+lastSync.textContent+'\nCheck encrypted conversation storage in Settings for the current protection status. Audio and original files remain outside this protection.'});
const studioTools=h('div',{class:'studio-header-tools'},button('Quick note',()=>quickNote.open()),button('Desk',()=>show('companion')),button('Devices',()=>show('settings'),'studio-status'),button('Search',()=>void studio.open()));
const historyToggle=button('',()=>{drawer.hidden=false;void refreshHistory();});historyToggle.className='history-toggle';historyToggle.setAttribute('aria-label','Open conversation history');historyToggle.append(sectionIcon('menu'));
root.append(h('header',{class:'mobile-header'},wordmark(),h('span',{class:'mobile-local',text:'Stored on this phone'}),historyToggle),h('div',{class:'mobile-project'},title,studioTools),host,status,saveAlert.root,modeRail,nav,drawer,reader.root,studio.root);
for(const input of[title,prompt,draft,reply])input.addEventListener('input',autosave);
let historyTimer:ReturnType<typeof setTimeout>|undefined;search.addEventListener('input',()=>{searchEpoch++;clearTimeout(historyTimer);historyTimer=setTimeout(()=>void refreshHistory().catch(e=>notify(String(e))),200);});
responseLength.addEventListener('change',autosave);replyPlacement.addEventListener('change',autosave);
let gesture:{x:number;y:number}|undefined;
host.addEventListener('touchstart',e=>{const target=e.target as HTMLElement;if(e.touches.length!==1||target.closest('input,textarea,select,button,[contenteditable=true]')){gesture=undefined;return;}gesture={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
host.addEventListener('touchend',e=>{if(!gesture||busy)return;const start=gesture;gesture=undefined;const end=e.changedTouches[0],dx=end.clientX-start.x,dy=end.clientY-start.y;if(Math.abs(dx)>90&&Math.abs(dx)>Math.abs(dy)*2&&(start.x<32||start.x>window.innerWidth-32)){const views=['documents','writing','audio','chat'],index=views.indexOf(active);if(index>=0){show(views[Math.max(0,Math.min(views.length-1,index+(dx<0?1:-1)))]);native?.haptic?.();}}else if(dy>90&&Math.abs(dx)<35&&host.scrollTop===0&&start.y<110){void studio.open();native?.haptic?.();}},{passive:true});
window.nativeKeyboard=visible=>document.documentElement.classList.toggle('keyboard-visible',visible);
window.nativeBack=()=>{const dialog=document.querySelector<HTMLDialogElement>('dialog[open]');if(dialog){dialog.close();return true;}if(!reader.root.hidden){reader.close();return true;}if(busy){notify('Please wait for the current operation to finish.');return true;}if(!drawer.hidden){drawer.hidden=true;return true;}if(active!=='home'){show('home');return true;}return false;};document.addEventListener('visibilitychange',()=>{if(document.hidden&&!busy)void save().catch(e=>notify(String(e)));});
foldGuidance(host);show(active);void run(async()=>{const previous=await projectSummaries();if(previous.length)project=(await getProject(previous[0].id))||project;load(previous.length>0);editor.refresh(project.id);notify('');void dashboard.refresh();native?.quickCaptureReady?.();});

editor.setNoteProvider(()=>projectSummaries());

let updateCheckSequence=0;
function readAndroidReleaseMetadata():Promise<string>{
 return new Promise(resolve=>{
  const id=String(++updateCheckSequence);
  const finish=(value:string)=>{
   clearTimeout(timer);
   delete window.anfUpdateResult;
   resolve(value);
  };
  const timer=setTimeout(()=>finish(''),12000);
  window.anfUpdateResult=(replyId,value)=>{if(replyId===id)finish(value);};
  try{native!.checkUpdate!(id);}catch{finish('');}
 });
}

// Auto-update popup (user, Dec 22 + 31, 2026; in-app download Dec 28, 2026):
// check on launch, on close and every 6 hours, pop the screen up by itself,
// silent offline. Download now downloads the exact contract APK inside AnF with
// progress, Pause/Resume and SHA-256 verification; installing over this app
// is then the user's tap in Android's installer (the OS step).
const checkAndroidUpdate=async():Promise<UpdateCheckResult|null>=>{
 if(!native?.downloadUpdate||!native.checkUpdate)throw Error('Update checks need the installed Android app.');
 const metadata=await readAndroidReleaseMetadata();
 if(!metadata)throw Error('Could not reach the release list.');
 try{
  let persistedIdentity:string|null=null;
  try{persistedIdentity=localStorage.getItem('anf-build-identity');}catch{}
  const identity=resolveBuildIdentity(androidBuildStamp,persistedIdentity,androidVersion);
  if(identity&&identity!==persistedIdentity){try{localStorage.setItem('anf-build-identity',identity);}catch{}}
  const releases=JSON.parse(metadata);
  const pick=pickAndroidRelease(releases,identity??androidVersion,
   {sameBasePlainOnce:!identity}); // marker never burned at check time; Later/Skip prefs govern repeats
  if(!pick){
   // Newer release, no verified Android file yet: say so, never
   // claim the installed version is the latest.
   if(!Array.isArray(releases))throw Error('Could not check for updates.');
   const newer=newerAndroidRelease(releases,identity??androidVersion);
   if(!newer){
    // Ahead of the newest release is named, never "latest".
    const tags=releases.map((r:any)=>typeof r?.tag_name==='string'?r.tag_name.replace(/^v/,''):null)
      .filter(Boolean) as string[];
    if(!tags.length)throw Error('Could not check for updates.');
    const ahead=tags.every(t=>(compareVersions(t,androidVersion)??0)<0);
    if(ahead)return {offer:{current:androidVersion,latest:androidVersion,
      platform:'Android',downloadable:false,actionLabel:'Ahead of latest',
      note:`You have ${androidVersion}, ahead of the latest published release.`},
     update:async()=>({message:'Nothing to download.'})};
    return null;
   }
   return {offer:{current:androidVersion,latest:newer.latest,newer:true,
     platform:'Android',publishedAt:newer.publishedAt,notes:newer.notes,
     downloadable:false,actionLabel:'Not ready for this phone yet',
     note:`AnF ${newer.latest} is out, but no verified Android file yet. Nothing was downloaded — check again later.`},
    update:async()=>({message:`AnF ${newer.latest} is out, but no verified Android file yet. Nothing was downloaded — check again later.`})};
  }
  return {
   offer:{...pick.offer,actionLabel:'Download now',digest:pick.digest,
    fileName:pick.assetUrl.split('/').pop()??null,
    progressLabel:'Downloading the update inside AnF… Pause keeps what arrived; Resume continues it.'},
   pause:async()=>{native.cancelUpdateDownload?.();},
   update:async(onProgress)=>{
    const id=String(++updateCheckSequence);
    const error=await new Promise<string>(resolve=>{
     const timer=setTimeout(()=>{delete window.anfUpdateDownloadResult;delete window.anfUpdateProgress;resolve('The update download timed out. What arrived is kept — tap Resume update.');},6*60*60*1000);
     window.anfUpdateProgress=(phase,done,total)=>onProgress?.({phase,done,total});
     window.anfUpdateDownloadResult=(replyId,err)=>{if(replyId!==id)return;clearTimeout(timer);delete window.anfUpdateDownloadResult;delete window.anfUpdateProgress;resolve(err);};
     try{native.downloadUpdate!(id,pick.assetUrl,String(pick.sizeBytes),pick.digest);}
     catch{clearTimeout(timer);resolve('The update download could not start. Tap Resume update to try again.');}
    });
    if(error)throw Error(error);
    return {message:'Downloaded in AnF and checked. Nothing installed yet.',
     guidance:'Install over the existing AnF — do not uninstall first, or your data goes with it. Android only installs it if it is signed with the same key as the installed app, and may ask once to allow AnF to install updates.',
     next:{label:'Install update (Android installer)',run:async()=>{
      const outcome=native.installUpdate?.()??'missing';
      if(outcome==='settings')return 'Android Settings opened: allow AnF to install updates, come back, and tap Install update again. The verified file is kept.';
      if(outcome==='missing')return 'The verified update file is no longer in AnF. Tap Download now to download it again.';
      return 'Android installer opened. Confirm there to finish; your data is kept.';
     }}};
   },
  };
 }catch(error){if(error instanceof Error&&/release list|installed Android/.test(error.message))throw error;return null;}
};
startUpdatePopup(root,checkAndroidUpdate);
// Manual check: a physical tap in Settings always answers, even for a
// version the automatic popup was told to skip or remind about later.
const updateStatus=h('p',{class:'muted',role:'status',text:'AnF checks for a newer release on launch, on close and every 6 hours, and pops up by itself. Nothing downloads without your tap.'});
const updateCheckBtn=button('Check for updates',()=>{updateCheckBtn.disabled=true;updateStatus.textContent='Checking…';void runManualUpdateCheck(root,checkAndroidUpdate).then(outcome=>{
 updateStatus.textContent=outcome==='shown'?'A newer release is available — see the popup.'
  :outcome==='none'?'You have the latest published version.'
  :'Could not check for updates. Check your connection and tap Check for updates again.';
}).finally(()=>{updateCheckBtn.disabled=false;});});
panels.get('settings')?.append(h('h2',{text:'Updates'}),updateStatus,updateCheckBtn);
