import {snapshotPanel,type SavedVersion} from './snapshot-panel';
import {vaultPanel,type VaultStatus} from './vault-panel';
import {workflowButtons} from './workflows';
import {createWorkflowPathPanel} from './workflow-path';
import {quickCapture} from './quick-capture';
import {createAudioStudio} from './audio-studio';
import {createMusicHub} from './music-hub';
import {createListeningPlacePanel} from './listening-place';
import {fetchOnlineLyrics} from './lyrics-provider';
import {attachDesktopSpotube} from './spotube-desktop';
import {backupTools} from './backup-tools';
import {marketplacePanel,restoreTheme,restoreFont} from './addons';
import {updatesPanel,startDesktopUpdatePopup} from './updates';
import {startStuckSignal} from './stuck-signal';
import {offlineModelsPanel} from './offline-models';
import {offlineLibraryPanel} from './offline-library-panel';
import {createFirstRunSetup, engineResidencyNote, type EngineResidency} from './first-run-setup';
import {createTalkSetup} from './talk-setup';
import {chooseBrainProfileId,engineProfileId,ESCALATION_PROFILE_ID} from './local-ai-manager';
import {createStudio} from './studio';
import {appendDraft} from './knowledge-data';
import {fetchRelatedNotes,renderRelatedNotes} from './related-notes';
import {createReplyToDraft} from './reply-to-draft';
import {createSaveAlert} from './save-alert';
import {libraryCard,refreshLibrary,libraryControls} from './library';
import {createDashboard,foldGuidance} from './dashboard';
import {assertCaptureReadback,captureText,dayName} from './dashboard-data';
import {createReader} from './reader';
import {mountDocumentIntake,installWindowDropGuard} from './document-drop';
import {parseDocument,parsedHash,pdfMetadata,documentExt,type ParsedDocument} from '../../../shared/domain/document-intake';
import {readAloudDraft} from './read-aloud';
import {createVirtualList,debounce} from './virtual-list';
import {createLazyViewRegistry} from './lazy-views';
import {neuralSpeechEnabled,neuralSpeechToggleAvailable,setNeuralSpeechEnabled} from './neural-speech';
import {clipText,type ReadingState} from './reader-data';
import '../always-forever-sans.css';
import './workspace.css';
import './anf-design.css';
import './anf-color.css';
import './anf-tonal.css';
import './anf-glass.css';
import './form-ux.css';
import { installFormUx } from './form-ux';

installFormUx();
import {attachNavRail} from './nav-rail';
import {attachTopbarScrollHide} from './topbar-scroll';
import {openIntegrationsDrawer} from './apps-catalog';
import {loadKoreaderSettings,saveKoreaderSettings} from './koreader-bridge';
import {loadSubsonicSettings,saveSubsonicSettings,saveSubsonicPassword,testSubsonic,connectDemoSubsonic} from './subsonic';
import {sectionIcon,wordmark} from './anf-brand';
import {invoke} from '@tauri-apps/api/core';
import {emitTo,listen} from '@tauri-apps/api/event';
import {h} from '../views/dom';
import {BROWSER_APPS} from '../core/ai';
import {createWritingEditor,renderWriting} from './writing';
import {followups,needsClarification} from './followups';
import {createOpdsPanel} from './opds-panel';
import {paginatedResponse} from './response-pages';
import {createZimReader,extractZimArticleText} from './zim-reader';
import {createJarvisCommandDesk} from './jarvis/jarvis-command-desk';
import {fetchAirQuality,fetchWeather,type JarvisActionContext} from './jarvis/voice/jarvis-voice-agent';
import {useFahrenheit as anfUseFahrenheit} from './jarvis/voice/anf-temperature-unit';
import {createAnFToolSession,anfTieredTools,anfToolLadder,anfLadderAttemptTools,needsBroaderTools,executeAnFToolCalls,executeAnFAction,getAnFSystemPrompt,getAnFMemoryPrompt,ANSWER_ONLY_NOTE,type AnFAskReply} from './jarvis/voice/anf-actions';
import {anfCommands} from './anf-commands';
import {createAnFLog} from './jarvis/anf-log';
import {guardAnFSpeech,isAnFPriceAction,isLoopDataTool,anfActionRisk,wantsAnFToolLoop} from './jarvis/voice/anf-action-guard';
import {runAnFToolLoop} from './jarvis/voice/anf-tool-loop';
import {anfRunStatus,type AnFRunStatus} from './jarvis/anf-run-status';
import {listFacts,rememberFact,deleteFact,clearFacts} from './jarvis/voice/jarvis-memory';
import {
  createReminder,
  listReminders,
  listRemindersWithHealth,
  cancelReminder,
  clearReminders,
  snoozeNextReminder,
  scheduleDailyBriefing,
  getDailyBriefingSchedule,
  cancelDailyBriefingSchedule,
  type AnFReminder,
} from './jarvis/voice/jarvis-schedule';
import {createCloudBackupPanel} from './cloud-backup-panel';

const workspaceStartTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
// Run traces go to the same local AnF log the desk writes: one run_id per
// model request, model/tool/verdict spans with timings and names only —
// never the question, tool arguments or results. Read with scripts/anf-traces.mjs.
const anfTraceLog=createAnFLog(entry=>invoke('anf_log_append',{entry}));

type Turn={role:'user'|'assistant';content:{text:string}[]};
type Source={reading?:ReadingState|null;name:string;title?:string|null;authors?:string[];chapters?:string[];hash?:string|null;text:string;pages:{number:number;text:string;ocr:boolean}[];path:string|null};
type Evidence={id:number;sourceName:string;page:number|null;text:string;ocr:boolean};
type Project={revision?:string;id:string;name:string;title:string;question:string;draft:string;history:Turn[];sources:Source[];memory:string;model:string};
type Entry={id:string;name:string;updated:number;snippet?:string;draft_bytes?:number};
let writing:ReturnType<typeof createWritingEditor>|undefined;
let searchRequest=0;
const progress=h('span',{class:'progress-text'}),diagnosticDetails=h('pre',{class:'diagnostic-details'});
let lastSavedSignature='';
let projectRevision:string|undefined;
let projectId='',history:Turn[]=[],sources:Source[]=[],busy=false,job=0,operation=0,projectGeneration=0;
let saveTimer:ReturnType<typeof setTimeout>|undefined,saveQueue:Promise<void>=Promise.resolve();
let previewId='';
const root=document.getElementById('workspace-root')!;
const shell=h('div',{class:'workspace-layout'}),sidebar=h('aside',{class:'history-sidebar'}),main=h('main',{class:'workspace-content'});
const searchHistory=h('input',{type:'search',placeholder:'Search conversations…','aria-label':'Search saved conversations','data-keep-enabled':true,maxlength:256}) as HTMLInputElement;
const historyItems=h('nav',{'aria-label':'Conversation history'});
const relatedSection=h('section',{'aria-label':'Related notes'});
const virtualHistoryList=createVirtualList<Entry>({
  itemHeight:54,
  overscan:4,
  scrollContainer:sidebar,
  role:'none',
  renderItem:e=>{
    const b=h('button',{class:'history-item',title:e.name+' · '+new Date(e.updated).toLocaleString(),'aria-current':e.id===projectId?'true':'false'},
      h('strong',{text:e.name}),
      h('time',{datetime:new Date(e.updated).toISOString(),text:historyDate(e.updated)}),
      showPreviews.checked&&e.snippet?h('small',{text:e.snippet}):null
    ) as HTMLButtonElement;
    b.disabled=busy;
    b.addEventListener('click',()=>{selector.value=e.id;selector.dispatchEvent(new Event('change'));});
    return b;
  }
});
historyItems.append(virtualHistoryList.root);
shell.append(sidebar,main);root.replaceChildren(shell);
sidebar.append(h('h2',{text:'History'}),searchHistory,historyItems);
const status=h('p',{class:'hint',role:'status',text:'Starting workspace…'});
const saved=h('p',{class:'hint',role:'status',text:'On this computer'});
// UI-04: bringing the workspace to the front folds an open island so it does not cover the work, unless the person keeps it open.
const keepIsland=h('input',{type:'checkbox','data-keep-enabled':true}) as HTMLInputElement;
// UI-05: previews can show private text in the sidebar, so they can be turned off.
const showPreviews=h('input',{type:'checkbox','data-keep-enabled':true}) as HTMLInputElement;
try{showPreviews.checked=localStorage.getItem('anf-history-previews')!=='0';}catch{showPreviews.checked=true;}
showPreviews.addEventListener('change',()=>{try{localStorage.setItem('anf-history-previews',showPreviews.checked?'1':'0');}catch{/* not remembered this time */}void refreshProjects().catch(()=>{/* list refreshes next time */});});
function historyDate(ms:number){const d=new Date(ms),now=new Date();return d.toDateString()===now.toDateString()?'Today, '+d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):d.toLocaleDateString([],{day:'numeric',month:'short',year:d.getFullYear()===now.getFullYear()?undefined:'numeric'});}
try{keepIsland.checked=localStorage.getItem('anf-keep-island-open')==='1';}catch{/* preference unavailable: default to folding */}
keepIsland.addEventListener('change',()=>{try{localStorage.setItem('anf-keep-island-open',keepIsland.checked?'1':'0');}catch{/* not remembered this time */}});
// The island never takes focus (it is non-activating), so a click back into the workspace counts as well as focus.
let lastFold=0;
const foldIsland=()=>{if(keepIsland.checked||Date.now()-lastFold<800)return;lastFold=Date.now();void emitTo('island','workspace-focused').catch(()=>{/* island not running */});};
window.addEventListener('focus',foldIsland);window.addEventListener('pointerdown',foldIsland,{capture:true,passive:true});
const saveAlert=createSaveAlert({retry:()=>saveProject(),keepCopy:{label:'Save draft as a file',run:async()=>{status.textContent=`Copy saved: ${await invoke<string>('workspace_save',{title:title.value||'Recovered draft',text:draft.value,format:'txt'})}`;}}});
const replyDraft=createReplyToDraft({draft:()=>draft.value,setDraft:text=>{draft.value=text;writing?.refresh(projectId);autosave();},show:()=>showView('writing'),notify:text=>{status.textContent=text;}});
const name=h('input',{value:'My project','aria-label':'Project name',maxlength:160}) as HTMLInputElement;
const selector=h('select',{'aria-label':'Saved project'}) as HTMLSelectElement;
const model=h('select',{'aria-label':'Local model'},
  h('option',{value:'balanced',text:'Qwen3.5 4B · always-on brain (2.9 GB)'}),
  h('option',{value:'deepseek-v4-pro-qwen3.5-9b',text:'DeepSeek V4 Pro · Qwen3.5 9B Uncensored (5.8 GB)'}),
) as HTMLSelectElement;
// Working brain for routine work, set from the hardware profile in
// diagnostics(). Safe default is the always-on 4B until RAM is measured:
// routine questions must never load the 9B on a small machine.
let workingEngineProfile='balanced';
let readyConfirmed=false;
model.value=workingEngineProfile;
const contextScope=h('select',{'aria-label':'AI context'},...[["loaded","Loaded documents"],["document","First document"],["draft","Active draft"],["none","General - no saved context"]].map(([value,text])=>h('option',{value,text})));
const replyLength=h('select',{'aria-label':'Response length'},h('option',{value:'standard',text:'Standard response'}),h('option',{value:'long',text:'Long response · aim for 1,700 words'})) as HTMLSelectElement;
const question=h('textarea',{rows:3,placeholder:'Ask a question, request a draft, or ask about loaded sources…','aria-label':'Your question'}) as HTMLTextAreaElement;
const questionCount=h('p',{class:'hint','aria-live':'polite'});
function updateQuestionCount(){const size=new TextEncoder().encode(question.value).length;questionCount.textContent=`${size.toLocaleString()} / 10,000 bytes`+(size>10000?' · Too long: attach the background material as a document.':'');question.setAttribute('aria-invalid',String(size>10000));}
question.addEventListener('input',updateQuestionCount);
const title=h('input',{value:'My document','aria-label':'Document title',maxlength:300}) as HTMLInputElement;
const exportFormat=h('select',{'aria-label':'Writing export format'},h('option',{value:'docx',text:'Word (.docx)'}),h('option',{value:'pdf',text:'PDF (.pdf)'}),h('option',{value:'txt',text:'Plain text (.txt)'}),h('option',{value:'md',text:'Markdown (.md)'}),h('option',{value:'html',text:'Web page (.html)'}),h('option',{value:'rtf',text:'Rich text (.rtf)'}),h('option',{value:'article-html',text:'Substack Article (.html)'}),h('option',{value:'article-rss',text:'Substack RSS feed (.xml)'})) as HTMLSelectElement;
const speechVoice=h('select',{'aria-label':'Read-aloud voice'}) as HTMLSelectElement;
const draft=h('textarea',{rows:12,placeholder:'Replies appear here. Edit before saving.','aria-label':'Editable reply or document'}) as HTMLTextAreaElement;
const memory=h('textarea',{rows:3,placeholder:'Preferences, goals, or conversation notes to remember…','aria-label':'Project memory',maxlength:12000}) as HTMLTextAreaElement;
const followupHost=h('div',{class:'row','aria-label':'Suggested follow-up questions'});
function renderFollowups(){followupHost.replaceChildren(...(history.length||sources.length?followups(sources.length>0):[]).map(item=>{const b=h('button',{text:item.label});b.addEventListener('click',()=>{if(busy)return;question.value=item.question;updateQuestionCount();autosave();showView('chat');status.textContent='Follow-up prepared. Edit it if you like, then choose Ask local AI.';});return b;}));}
const sourceList=h('div',{class:'document-shelf'}),evidenceList=h('div',{}),conversation=h('div',{class:'conversation'});
const file=h('input',{type:'file',multiple:'true',accept:'.pdf,.mobi,.azw3,.azw,.prc,.txt,.epub,.rtf,.fb2,.docx,.odt,.html,.htm,.md,.markdown,.cbz,.djvu,.zip,.m4b,.mp3,.m4a,.ogg,.opus,.wav,.flac,.png,.jpg,.jpeg,.webp,.csv,.json,.log,.zim','aria-label':'Choose up to four documents, books, archives, audio or images'}) as HTMLInputElement;
const url=h('input',{type:'url',placeholder:'https://example.com/article','aria-label':'Webpage address'}) as HTMLInputElement;
let webActive=false;
const webSwitch=h('input',{type:'checkbox','aria-label':'Search the web','data-keep-enabled':true});
const searchTerms=h('input',{type:'search',maxlength:1000,'aria-label':'Public web search terms',placeholder:'Public search terms — no document text'});
const searchResults=h('div',{}),webState=h('p',{class:'hint',text:'Off · New searches and webpage reading are disabled. Saved web sources remain available offline.'});
const webResearch=h('section',{'aria-label':'Optional web research'},h('label',{},webSwitch,' Search the web'),webState,h('p',{class:'hint',text:'Search sends only the terms below to DuckDuckGo. Documents, chat history and memory are not sent. Choose a result to read its page locally.'}),searchTerms,h('div',{class:'row'},button('Search web',async active=>{if(!webSwitch.checked)throw Error('Turn on Search the web first.');webActive=true;try{const hits=await invoke<Array<{title:string;url:string;snippet:string}>>('workspace_search_web',{job,query:searchTerms.value,enabled:webSwitch.checked});if(active!==operation||!webSwitch.checked)return;searchResults.replaceChildren(...hits.map(hit=>h('article',{class:'source'},h('h3',{text:hit.title}),h('p',{text:hit.snippet}),h('p',{class:'hint',text:hit.url}),button('Read this source',a=>addWebSource(hit.url,a),'Read webpage'),button('Open website',async()=>{if(!webSwitch.checked)throw Error('Web search is off.');await invoke('open_url',{url:hit.url});}))));status.textContent='Search results are summaries. Choose Read this source to use a page as evidence.';}finally{webActive=false;}},'Search web'),button('Open search in browser',async()=>{if(!webSwitch.checked)throw Error('Turn on Search the web first.');if(!searchTerms.value.trim())throw Error('Enter public search terms first.');await invoke('open_url',{url:'https://duckduckgo.com/?q='+encodeURIComponent(searchTerms.value)});})),searchResults);
webSwitch.addEventListener('change',()=>{webState.textContent=webSwitch.checked?'On · Searches happen only when you press Search.':'Off · No new searches. Saved web sources remain available offline.';if(!webSwitch.checked){searchResults.replaceChildren();if(webActive&&busy)cancel.click();}});
async function addWebSource(address:string,active:number){if(!webSwitch.checked)throw Error('Turn on Search the web before reading a new webpage.');if(sources.length>=4)throw Error('Remove a source first (four maximum).');webActive=true;try{const source=await invoke<Source>('workspace_read_web',{url:address,job,webEnabled:true});if(active!==operation||!webSwitch.checked)return;sources.push(source);renderSources();await saveProject();status.textContent='Web source saved locally. Return to Chat to ask follow-up questions; citations show the source URL.';}finally{webActive=false;}}
const folder=h('input',{'aria-label':'Destination folder',placeholder:'Full folder path, such as C:\\Users\\you\\Documents'}) as HTMLInputElement;
const folderName=h('input',{'aria-label':'New folder name',value:'My letters',maxlength:160}) as HTMLInputElement;
const openPath=h('input',{'aria-label':'Document to open',placeholder:'Full path of a document to open'}) as HTMLInputElement;
const actionFiles=h('input',{type:'file',multiple:'true',accept:'.pdf,.mobi,.azw3,.azw,.prc,.epub,.rtf,.fb2,.txt,.md,.markdown,.html,.htm,.csv,.json,.log,.docx,.odt,.cbz,.djvu,.zip,.m4b,.mp3,.m4a,.ogg,.opus,.wav,.flac,.png,.jpg,.jpeg,.webp,.zim','aria-label':'Choose documents to organize'}) as HTMLInputElement;
let organizedPaths:string[]=[];
const actionDescription=h('pre',{class:'preview',text:'Choose an action to see its exact changes.'});
const cancel=h('button',{text:'Cancel',disabled:true}) as HTMLButtonElement;
cancel.addEventListener('click',()=>{if(!busy)return;operation++;const activeJob=job;job=0;cancel.disabled=true;void invoke('workspace_cancel',{job:activeJob||null}).then(()=>{status.textContent='Cancellation requested. A scanned page already being processed may finish before reading stops.';}).catch(e=>{status.textContent=String(e);}).finally(()=>setBusy(false));});

const busyControls=new Map<HTMLInputElement,boolean>();
// UI-06: while the AI answers, writing stays open; only controls that would conflict are paused.
function setBusy(value:boolean,keepWriting=false){busy=value;writing?.setReadOnly(value&&!keepWriting);updateQuestionCount();root.setAttribute('aria-busy',String(value));for(const el of root.querySelectorAll('button,input,textarea,select'))if(!el.hasAttribute('data-keep-enabled')&&!(value&&keepWriting&&el.closest('#panel-writing'))){const control=el as HTMLInputElement;if(value){busyControls.set(control,control.disabled);control.disabled=true;}else control.disabled=busyControls.get(control)??false;}if(!value)busyControls.clear();cancel.disabled=!value;apply.disabled=value||!previewId;if(!value){progress.textContent='';writing?.refresh(projectId);}}
async function run(action:(active:number)=>Promise<unknown>,label='Working'){
  if(busy){if(!status.textContent?.startsWith('Wait'))status.textContent=`Wait for ${progress.textContent?.split(' · ')[0]||'the current task'} to finish, or press Cancel.`;return;}const active=++operation;const canCancel=/^(Thinking locally|Continuing locally|Summarizing conversation|Reading documents|Read webpage|Search web|Summarize PDF|Write a letter|Compare documents|Explain webpage|Improve clarity and flow|Review writing style)/.test(label);setBusy(true,canCancel);cancel.disabled=!canCancel;const started=Date.now();
  status.textContent=`${label}…`;
  const ticker=setInterval(()=>{if(operation===active)progress.textContent=`${label} · ${Math.floor((Date.now()-started)/1000)}s${canCancel?' · Cancel available':''}`;},1000);
  try{const startedJob=await invoke<number>('workspace_begin');if(active!==operation){await invoke('workspace_cancel',{job:startedJob});return;}job=startedJob;await action(active);if(active===operation&&status.textContent===`${label}…`)status.textContent='Completed.';}
  catch(e){if(active===operation)status.textContent=String(e).replace(/^Error:\s*/,'');}
  finally{clearInterval(ticker);if(active===operation){job=0;setBusy(false);}}
}
function button(label:string,action:(active:number)=>Promise<unknown>,progress=label):HTMLButtonElement{const b=h('button',{text:label}) as HTMLButtonElement;b.addEventListener('click',()=>void run(action,progress));return b;}
function snapshot():Project{return{id:projectId,name:name.value.trim()||'My project',title:title.value,question:question.value,draft:draft.value,history:structuredClone(history),sources:structuredClone(sources),memory:memory.value,model:'deepseek-v4-pro-qwen3.5-9b'};}
async function refreshRelatedNotes(entries:Entry[]){
  if(!projectId){renderRelatedNotes(relatedSection,[],()=>{});return;}
  const source={id:projectId,title:title.value||name.value,text:[question.value,draft.value,memory.value].filter(Boolean).join(' ')};
  const notes=entries.filter(e=>e.id!==projectId).map(e=>({id:e.id,title:e.name,text:e.snippet??''}));
  try{
    const related=await fetchRelatedNotes(source,notes,5);
    renderRelatedNotes(relatedSection,related,id=>{selector.value=id;selector.dispatchEvent(new Event('change'));});
  }catch{
    renderRelatedNotes(relatedSection,[],()=>{});
  }
}
let refreshInFlight:Promise<void>|undefined,refreshAgain=false;
function refreshProjects():Promise<void>{
  // Autosave, dashboard, studio and backup all ask for the same list, often
  // in the same breath. One list at a time; a call that arrives during one
  // schedules exactly one more, so the list still ends up current.
  if(refreshInFlight){refreshAgain=true;return refreshInFlight;}
  refreshInFlight=(async()=>{
    try{
      do{
        refreshAgain=false;
        const entries=await invoke<Entry[]>('workspace_list_projects',{query:''});
        selector.replaceChildren(h('option',{value:'',text:'Choose a saved project…'}),...entries.map(e=>h('option',{value:e.id,text:e.name})));
        selector.value=projectId;
        if(searchHistory.value.trim())await searchProjects();else renderProjectHistory(entries);
        void refreshRelatedNotes(entries);
      }while(refreshAgain);
    }finally{refreshInFlight=undefined;}
  })();
  return refreshInFlight;
}
function renderProjectHistory(entries:Entry[]){
  if(!entries.length){
    virtualHistoryList.setItems([]);
    historyItems.replaceChildren(h('p',{class:'hint',text:searchHistory.value?'No matching conversations.':'Start a conversation. It will be saved here.'}));
  }else{
    if(!historyItems.contains(virtualHistoryList.root)){
      historyItems.replaceChildren(virtualHistoryList.root);
    }
    virtualHistoryList.setItems(entries);
  }
}
async function searchProjects(){const request=++searchRequest;try{const entries=await invoke<Entry[]>('workspace_list_projects',{query:searchHistory.value});if(request===searchRequest)renderProjectHistory(entries);}catch(e){if(request===searchRequest)status.textContent=String(e);}}
searchHistory.addEventListener('input',debounce(()=>{searchRequest++;void searchProjects();},150));
function saveProject():Promise<void>{if(saveTimer)clearTimeout(saveTimer);saveTimer=undefined;const p=snapshot();const current=projectGeneration;saveQueue=saveQueue.catch(()=>{}).then(async()=>{try{if(current===projectGeneration)p.id=projectId;const signature=JSON.stringify(p);if(current===projectGeneration&&signature===lastSavedSignature){saved.textContent='Saved locally. No changes to save.';saveAlert.saved();return;}const result=await invoke<Project>('workspace_save_project',{project:p,expectedRevision:current===projectGeneration?projectRevision:undefined});if(current===projectGeneration){if(projectId&&projectId!==result.id){name.value=result.name;status.textContent='Both devices changed this conversation. Your work was kept as a conflict copy; the other version is in History.';}projectId=result.id;projectRevision=result.revision;lastSavedSignature=JSON.stringify({...p,id:result.id,name:result.name});saved.textContent='Saved locally. Full conversation and loaded source text are retained.';}saveAlert.saved();if(current===projectGeneration)await refreshProjects().catch(e=>{status.textContent=`Saved, but the history list could not refresh: ${String(e)}`;});}catch(e){saved.textContent=`Could not save: ${String(e)}`;saveAlert.failed(e);throw e;}});return saveQueue;}
function autosave(){if(saveTimer)clearTimeout(saveTimer);saved.textContent='Unsaved changes…';saveTimer=setTimeout(()=>void saveProject().catch(()=>{}),800);}
let shownMessages=40;
function renderHistory(){renderFollowups();
  conversation.replaceChildren();
  if(history.length>shownMessages){const older=h('button',{text:'Show earlier messages'});older.addEventListener('click',()=>{shownMessages+=40;renderHistory();});conversation.append(older);}
  for(const turn of history.slice(-shownMessages)){
    const text=turn.content.map(p=>p.text).join('\n');
    let tools:HTMLButtonElement[];
    if(turn.role==='assistant'){
      const copyBtn=h('button',{text:'Copy',type:'button',title:'Copy answer to clipboard',onclick:async()=>{
        try{await navigator.clipboard.writeText(text);status.textContent='Answer copied to clipboard.';}catch{status.textContent='Could not copy response.';}
      }}) as HTMLButtonElement;
      tools=replyDraft.actions(text);
      tools.unshift(copyBtn);
    }
    else{const reuse=h('button',{text:'Use this question'}) as HTMLButtonElement;reuse.addEventListener('click',()=>{if(busy)return;question.value=text;showView('chat');autosave();});tools=[reuse];}
    for(const b of tools)b.disabled=busy;
    conversation.append(h('article',{class:'message '+turn.role},h('h3',{text:turn.role==='user'?'You':'AnF · Offline'}),turn.role==='assistant'?paginatedResponse(text):h('pre',{text}),h('div',{class:'row'},...tools)));
  }
}
const reader=createReader(()=>{autosave();refreshLibrary(sourceList);},(text,source)=>{draft.value=clipText(draft.value,text,source);writing?.refresh(projectId);autosave();},message=>{status.textContent=message;},(text,source)=>{question.value='Explain this excerpt from '+source+':\n\n'+text;showView('chat');updateQuestionCount();autosave();status.textContent='Question prepared. Choose Ask local AI when ready.';});root.append(reader.root);
const opds=createOpdsPanel({notify:t=>{status.textContent=t;},allowed:()=>!busy,openUrl:url=>invoke('open_url',{url}),addSource:async address=>{if(!webSwitch.checked)throw Error('Turn on Search the web before reading a new webpage.');if(sources.length>=4)throw Error('Remove a source first (four maximum).');const source=await invoke<Source>('workspace_read_web',{url:address,job,webEnabled:true});sources.push(source);renderSources();await saveProject();},importBytes:async(fileName,bytes)=>{if(sources.length>=4)throw Error('Remove a source first (four maximum).');if(bytes.byteLength>50*1024*1024)throw Error('Choose files under 50 MB.');const ingested=await invoke<{path:string}>('ingest_bytes',bytes,{headers:{'x-file-name':encodeURIComponent(fileName)}});const source=await invoke<Source>('workspace_read_file',{path:ingested.path,job});sources.push(source);renderSources();await saveProject();}});
function renderSources(){reader.close();renderFollowups();sourceList.replaceChildren(...sources.map((s,index)=>{const remove=h('button',{text:'Remove'});remove.addEventListener('click',()=>{if(busy)return;sources.splice(index,1);renderSources();evidenceList.replaceChildren();autosave();});const preview=h('details',{},h('summary',{text:`${s.title||s.name}${s.authors?.length?' · by '+s.authors.join(', '):''} · ${s.pages.length?s.pages.length+' pages · ':''}${s.chapters?.length&&s.chapters.length>1?s.chapters.length+' chapters · ':''}${s.text.length.toLocaleString()} characters${s.pages.some(p=>p.ocr)?' · includes OCR':''} · read locally`}),h('pre',{text:s.text.slice(0,1200)+(s.text.length>1200?'\n... Open reader for the full text.':'')}));const read=h('button',{text:'Open reader'});read.addEventListener('click',()=>{if(!busy)reader.open(s);});return libraryCard(s,read,preview,remove);}));if(!sources.length)sourceList.append(h('p',{class:'hint',text:'No source loaded.'}));refreshLibrary(sourceList);}
function renderEvidence(items:Evidence[]){evidenceList.replaceChildren();if(!items.length)return;evidenceList.append(h('h3',{text:'Check the evidence used for this answer'}),h('p',{class:'hint',text:'These excerpts were sent to the local model. Citations in its reply can still be wrong. Open each excerpt to check the words and page.'}),...items.map(e=>h('details',{},h('summary',{text:`[${e.id}] ${e.sourceName}${e.page?' · page '+e.page:''}${e.ocr?' · OCR':''}`}),h('pre',{text:e.text}),...(e.sourceName.startsWith('https://')?[h('button',{text:'Open source website',onclick:()=>void invoke('open_url',{url:e.sourceName})})]:[]))));}
function refreshSpeechVoices(){const synth=window.speechSynthesis;if(!synth)return;speechVoice.replaceChildren(h('option',{value:'',text:'System default voice'}),...synth.getVoices().map((v,i)=>h('option',{value:String(i),text:`${v.name}${v.lang?` · ${v.lang}`:''}`})));}
if('speechSynthesis'in window){refreshSpeechVoices();window.speechSynthesis.addEventListener('voiceschanged',refreshSpeechVoices);}
function readAloud(){readAloudDraft({text:draft.value,voiceIndex:speechVoice.value,synth:('speechSynthesis' in window)?window.speechSynthesis:null,onStatus:m=>{status.textContent=m;}});}
function stopReading(){window.speechSynthesis?.cancel();status.textContent='Read-aloud stopped.';}
function printDraftPdf(){
  if(!draft.value.trim())throw Error('Write or generate text first.');
  document.getElementById('print-document')?.remove();
  const page=h('article',{id:'print-document'},h('h1',{text:title.value||'Document'}),renderWriting(draft.value));
  document.body.append(page);
  window.addEventListener('afterprint',()=>page.remove(),{once:true});
  try{window.print();}catch(e){page.remove();throw e;}
  status.textContent='Choose Microsoft Print to PDF in the print dialog to save a PDF copy.';
}
function compact(text:string,max=1900){const encoded=new TextEncoder();let result='';let n=0;for(const char of Array.from(text).reverse()){const size=encoded.encode(char).length;if(n+size>max)break;result=char+result;n+=size;}return result;}
async function ask(active:number,continuePart=false){
  const query=question.value.trim();
  if(!query){status.textContent='Enter a question first.';return;}
  updateQuestionCount();
  if(new TextEncoder().encode(query).length>10000)throw Error('This question exceeds 10,000 bytes. Attach longer background material as a document.');
  if(needsClarification(query)){status.textContent='What would you like to do with this material: summarize it, explain a section, compare sources, or draft something? Please include your audience or purpose.';return;}
  if(!history.length&&['My project','New project'].includes(name.value))name.value=Array.from(query).slice(0,35).join('');
  await saveProject();
  const recent=history.slice(-10).map(t=>({role:t.role,content:[{text:compact(t.content[0].text)}]}));
  const askModel=replyLength.value==='long'?ESCALATION_PROFILE_ID:workingEngineProfile;
  // Show the question at once and the answer as it is written. A local
  // answer can take minutes; a blank conversation for all of it reads as a
  // hang. These two articles are display only — history (and the draft)
  // change exactly as before, once the whole reply returns, and
  // renderHistory() then replaces them with the saved turns.
  const liveBody=h('pre',{text:'Writing…'});
  const liveNote=h('p',{class:'hint',text:''});
  conversation.append(
    h('article',{class:'message user'},h('h3',{text:'You'}),h('pre',{text:query})),
    h('article',{class:'message assistant'},h('h3',{text:'AnF · Offline'}),liveBody,liveNote));
  liveBody.scrollIntoView({block:'nearest'});
  let streamed='';
  const off=await listen<{id:number;text:string}>('workspace-reply-part',e=>{
    if(e.payload.id!==active||active!==operation)return;
    streamed+=e.payload.text;
    liveBody.textContent=streamed;
  });
  let reply:{text:string;notice:string;evidence:Evidence[]};
  try{
    // One run, never a blind identical retry: re-invoking on any error made
    // a validation or timeout failure run the model a second time.
    reply=await invoke<{text:string;notice:string;evidence:Evidence[]}>('workspace_ask',{job,query,sources:contextScope.value==='none'?[]:contextScope.value==='draft'?[{name:title.value||'Active draft',text:draft.value,pages:[],path:null}]:contextScope.value==='document'?sources.slice(0,1):sources,history:contextScope.value==='none'?[]:recent,memory:contextScope.value==='none'?'':memory.value,model:askModel,longResponse:replyLength.value==='long',streamId:active});
  }catch(e){
    // Keep whatever arrived, labelled for what it is; it is not in history.
    if(!streamed)liveBody.textContent='';
    liveNote.textContent=streamed?'Stopped here. This part was not saved — copy it if you need it, then ask again when ready.':'Not answered. Your question is still in the box below.';
    throw e;
  }finally{off();}
  if(active!==operation){liveNote.textContent='Cancelled. This part was not saved.';return;}
  const combined=continuePart?draft.value+'\n\n## Part '+(history.filter(t=>t.role==='assistant').length+1)+'\n\n'+reply.text:reply.text;
  const draftFull=new TextEncoder().encode(combined).length>200000;
  // An answer fills an empty draft, or continues a long answer; it never overwrites writing the person already has.
  const intoDraft=!draftFull&&(continuePart||!draft.value.trim());if(intoDraft){draft.value=combined;writing?.refresh(projectId);}history.push({role:'user',content:[{text:query}]},{role:'assistant',content:[{text:reply.text}]});renderHistory();renderEvidence(reply.evidence);status.textContent=reply.notice+(draftFull?" This part is saved in conversation history; the writing draft has reached its size limit.":intoDraft?"":" Your draft was left as it is; use Add to draft under the answer to include it.");await saveProject();
  if(contextScope.value!=='none'&&history.length>=10&&history.length%10===0){
    const oldMemory=memory.value;status.textContent='Refreshing conversation memory…';
    const transcript=history.slice(-10).map(t=>t.role+': '+compact(t.content[0].text,650)).join('\n');
    try{const notes=await invoke<{text:string}>('workspace_ask',{job,query:'Update concise conversation memory. Preserve user preferences, goals, decisions and unfinished tasks. Keep under 120 words; no invented facts.',sources:[{name:'Recent conversation',text:transcript,pages:[],path:null}],history:[],memory:oldMemory,model:model.value});if(active!==operation)return;memory.value=notes.text.slice(0,12000);await saveProject();status.textContent=reply.notice+' Conversation memory refreshed; review it under Project memory.';}catch(e){if(active===operation)status.textContent=reply.notice+' Reply saved; memory refresh failed: '+String(e);}
  }
}
async function task(active:number,query:string,needs=0){
  if(query.startsWith('Edit the current draft')||query.startsWith('Review the current draft')){
    const start=draft.selectionStart,end=draft.selectionEnd,selected=end>start;
    const original=draft.value,text=selected?original.slice(start,end):original;
    if(!text.trim())throw Error('Write or paste a draft first.');
    if(new TextEncoder().encode(text).length>3000)throw Error('Select a shorter section of the draft (up to about 500 words) to edit or review at a time.');
    await saveProject();
    const reply=await invoke<{text:string;notice:string;evidence:Evidence[]}>('workspace_ask',{job,query:query+' The preceding message contains the exact draft section. For edits, return only the edited text.',sources:[],history:[{role:'user',content:[{text:'Draft section:\n'+text}]}],memory:'',model:model.value});
    if(active!==operation)return;
    const review=query.startsWith('Review');
    const proposed=selected&&!review?original.slice(0,start)+reply.text+original.slice(end):reply.text;
    writing?.offer(original,proposed,review);showView('writing');
    history.push({role:'user',content:[{text:query+'\n\n'+text}]},{role:'assistant',content:[{text:reply.text}]});
    renderHistory();renderEvidence([]);status.textContent='Suggestion ready. Review it before accepting changes.';await saveProject();return;
  }
  if(sources.length<needs)throw Error(needs===2?'Load two documents to compare.':'Load a PDF, document, or public webpage first.');question.value=query;await ask(active);
}
async function preview(kind:string){const paths=kind==='open'?[openPath.value]:organizedPaths;const result=await invoke<{id:string;lines:string[]}>('workspace_preview_action',{request:{kind,folder:folder.value,name:folderName.value,paths,text:draft.value}});previewId=result.id;actionDescription.textContent=result.lines.join('\n');status.textContent='Review these changes, then click Apply previewed action.';}
const apply=button('Apply previewed action',async()=>{if(!previewId)return;const id=previewId;previewId='';status.textContent=await invoke<string>('workspace_apply_action',{id});actionDescription.textContent='Action finished. Preview again before another action.';});apply.disabled=true;
for(const el of [folder,folderName,openPath,draft])el.addEventListener('input',()=>{previewId='';apply.disabled=true;});
for(const el of [name,title,question,draft,memory])el.addEventListener('input',autosave);model.addEventListener('change',autosave);
selector.addEventListener('change',()=>{const id=selector.value;if(!id)return;void run(async(active)=>{await saveProject();const p=await invoke<Project>('workspace_load_project',{id});if(active!==operation)return;projectGeneration++;replyDraft.reset();projectId=p.id;projectRevision=p.revision;name.value=p.name;title.value=p.title;question.value=p.question;draft.value=p.draft;history=p.history;sources=p.sources;memory.value=p.memory;model.value=p.model;lastSavedSignature=JSON.stringify(snapshot());previewId='';renderSources();renderHistory();evidenceList.replaceChildren();selector.value=p.id;saved.textContent='Reopened saved project.';status.textContent='Project ready.';},'Opening project');});
file.addEventListener('change',()=>{if(file.files)documentIntake.addFiles(file.files);file.value='';});
actionFiles.addEventListener('change',()=>void run(async(active)=>{organizedPaths=[];previewId='';const files=Array.from(actionFiles.files??[]);if(files.length>30)throw Error('Select at most 30 documents.');for(const f of files){if(f.size>50*1024*1024)throw Error('Select files under 50 MB.');const ingested=await invoke<{path:string}>('ingest_bytes',await f.arrayBuffer(),{headers:{'x-file-name':encodeURIComponent(f.name)}});if(active!==operation)return;organizedPaths.push(ingested.path);}status.textContent=`${organizedPaths.length} files selected. Choose Preview organization.`;}));

writing=createWritingEditor(draft,autosave,text=>{status.textContent=text;});
const panels=new Map<string,HTMLElement>(),navigation=h('nav',{class:'workspace-navigation','aria-label':'Workspace sections'}),viewTitle=h('h1',{text:'Chat'});
const panelHost=h('div',{class:'panel-host'});
const lazyRegistry=createLazyViewRegistry();
function ensureViewBuilt(id:string){const panel=panels.get(id);if(panel&&!lazyRegistry.isBuilt(id))lazyRegistry.build(id,panel);}
function showView(id:string){ensureViewBuilt(id);document.body.classList.toggle('music-view',id==='music');if(id==='home')void dashboard.refresh();for(const [key,panel] of panels)panel.hidden=key!==id;for(const b of navigation.querySelectorAll('button'))b.setAttribute('aria-current',b.getAttribute('data-view')===id?'page':'false');viewTitle.textContent=id==='jarvis'?'AnF':id.charAt(0).toUpperCase()+id.slice(1);document.dispatchEvent(new Event('anf-view-changed'));}
document.addEventListener('anf-switch-view',(e:Event)=>{const target=(e as CustomEvent<string>).detail;if(typeof target==='string'&&panels.has(target))showView(target);});
function section(id:string,label:string,...children:Node[]){const panel=h('section',{class:'workspace-panel',id:'panel-'+id,'aria-label':label},...children);panel.hidden=id!=='chat';panels.set(id,panel);panelHost.append(panel);const nav=h('button',{text:label,'data-view':id,'data-keep-enabled':true,'aria-current':id==='chat'?'page':'false'});nav.replaceChildren(sectionIcon(id),h('span',{text:label}));nav.addEventListener('click',()=>showView(id));navigation.append(nav);}
function lazySection(id:string,label:string,builder:(panel:HTMLElement)=>void){const panel=h('section',{class:'workspace-panel',id:'panel-'+id,'aria-label':label});panel.hidden=id!=='chat';panels.set(id,panel);panelHost.append(panel);lazyRegistry.register(id,p=>{builder(p);foldGuidance(p);});const nav=h('button',{text:label,'data-view':id,'data-keep-enabled':true,'aria-current':id==='chat'?'page':'false'});nav.replaceChildren(sectionIcon(id),h('span',{text:label}));nav.addEventListener('click',()=>showView(id));navigation.append(nav);}
const captureDaily=async (text:string)=>{if(busy)throw Error('Busy with another task — nothing was saved. Try again when it finishes.');let failure:unknown;await run(async()=>{try{await saveProject();const entries=await invoke<Entry[]>('workspace_list_projects',{query:''}),entry=entries.find(p=>p.name===dayName());const p=entry?await invoke<Project>('workspace_load_project',{id:entry.id}):{id:'',name:dayName(),title:dayName(),draft:'',question:'',history:[],sources:[],memory:'',model:'deepseek-v4-pro-qwen3.5-9b'} as Project;p.draft=captureText(p.draft,text);const savedDaily=await invoke<Project>('workspace_save_project',{project:p,expectedRevision:p.revision});const readBack=await invoke<Project>('workspace_load_project',{id:savedDaily.id});assertCaptureReadback(p.draft,readBack.draft);if(savedDaily.id===projectId){draft.value=savedDaily.draft;projectRevision=savedDaily.revision;lastSavedSignature=JSON.stringify(snapshot());writing?.refresh(projectId);}await refreshProjects();}catch(e){failure=e;throw e;}},'Saving quick capture');if(failure)throw failure;};
const quickNote=quickCapture(captureDaily,()=>!busy);
const dashboard=createDashboard({current:()=>({id:projectId,name:name.value,draft:draft.value,sources}),allowed:()=>!busy,notify:t=>status.textContent=t,
 list:()=>invoke<Entry[]>('workspace_list_projects',{query:''}),load:id=>invoke<Project>('workspace_load_project',{id}),read:source=>reader.open(source),write:()=>showView('writing'),
 open:async(id,line)=>{await run(async()=>{await saveProject();const p=await invoke<Project>('workspace_load_project',{id});projectGeneration++;replyDraft.reset();projectId=p.id;projectRevision=p.revision;name.value=p.name;title.value=p.title;question.value=p.question;draft.value=p.draft;history=p.history;sources=p.sources;memory.value=p.memory;model.value=workingEngineProfile;lastSavedSignature=JSON.stringify(snapshot());renderSources();renderHistory();writing?.refresh(projectId);showView('writing');if(line!==undefined)writing?.reveal(draft.value.split('\n').slice(0,line).join('\n').length+(line?1:0));},'Opening draft');},
 capture:captureDaily
});
section('home','Home',dashboard.root);
const newProject=button('New conversation',async()=>{await saveProject();projectGeneration++;replyDraft.reset();projectId='';projectRevision=undefined;lastSavedSignature='';name.value='New project';title.value='My document';question.value='';draft.value='';memory.value='';history=[];sources=[];renderSources();renderHistory();evidenceList.replaceChildren();await saveProject();showView('chat');status.textContent='New conversation ready.';},'New project');
sidebar.replaceChildren(wordmark(),h('p',{class:'offline-badge',text:'● Stored on this computer'}),navigation,newProject,h('h2',{class:'history-heading',text:'Conversations'}),searchHistory,button('Refresh history',async()=>{await refreshProjects();status.textContent='History refreshed. Open a conversation to see its latest saved version.';}),historyItems,relatedSection);
attachNavRail(sidebar,shell);
const attach=h('button',{text:'Attach documents',type:'button'});attach.addEventListener('click',()=>file.click());
// Drag-and-drop / picker intake: PDF and PNG/JPG keep the native reader
// (OCR for scanned pages/images); every other approved format parses
// locally in the page with a truthful receipt. Either way the text stays
// on this device until a question is sent to a provider the user chose.
const documentIntake=mountDocumentIntake({
  captureFence:()=>{const generation=projectGeneration;return()=>generation===projectGeneration;},
  parseFile:async(f,progress)=>{
    const ext=documentExt(f.name);
    const cap=['m4b','mp3','m4a','ogg','opus','wav','flac'].includes(ext)?200*1024*1024:50*1024*1024;
    if(f.size>cap)throw Error('Choose files under '+(cap/1024/1024)+' MB.');
    const bytes=new Uint8Array(await f.arrayBuffer());
    if(ext==='zim'){
      progress('Reading archive locally…');
      const zim=createZimReader();const meta=await zim.openArchive(bytes);
      let articleText='',articleTitle=f.name;
      if(meta.mainPageUrl){try{const art=await zim.readArticle(meta.mainPageUrl);articleText=extractZimArticleText(art);articleTitle=art.title||f.name;}catch{}}
      if(!articleText){const titles=await zim.searchTitles('',5);if(titles.length){try{const art=await zim.readArticle(titles[0].url);articleText=extractZimArticleText(art);articleTitle=art.title||titles[0].title;}catch{}}}
      if(!articleText){
        // Index fallback (restored): an archive with no readable main
        // article still yields its title index as a source.
        const titles=await zim.searchTitles('',15);
        articleText='OpenZIM Knowledge Archive: '+f.name+'\nTotal Articles: '+meta.articleCount+'\n\nIndex:\n'+titles.map(t=>'- '+t.title+' ('+t.url+')').join('\n');
      }
      return{format:'ZIM',fileName:f.name,byteSize:f.size,contentHash:parsedHash(bytes,articleText),title:articleTitle,authors:[],chapters:[{title:articleTitle,text:articleText}],text:articleText,chars:articleText.length} as ParsedDocument;
    }
    if(['pdf','png','jpg','jpeg'].includes(ext)){
      progress(ext==='pdf'?'Reading PDF locally (OCR for scanned pages)…':'Reading image locally (OCR)…');
      const nativeJob=await invoke<number>('workspace_begin');
      const ingested=await invoke<{path:string}>('ingest_bytes',bytes.buffer as ArrayBuffer,{headers:{'x-file-name':encodeURIComponent(f.name)}});
      const source=await invoke<Source>('workspace_read_file',{path:ingested.path,job:nativeJob});
      const meta=ext==='pdf'?pdfMetadata(bytes):{title:'',authors:[] as string[],pageCount:0};
      const doc:ParsedDocument={format:ext.toUpperCase() as ParsedDocument['format'],fileName:f.name,byteSize:f.size,contentHash:parsedHash(bytes,source.text),
        title:source.title||meta.title||f.name.replace(/\.[^.]+$/,''),authors:source.authors?.length?source.authors:meta.authors,
        pageCount:source.pages.length||meta.pageCount||undefined,
        chapters:source.pages.length?source.pages.map(pg=>({title:'Page '+pg.number,text:pg.text})):[{title:'Main',text:source.text}],
        text:source.text,chars:source.text.length,
        ...(ext==='pdf'?{}:{kind:'image' as const,note:'OCR text read locally'})};
      (doc as ParsedDocument&{nativeSource?:Source}).nativeSource={...source,hash:doc.contentHash,title:doc.title,authors:doc.authors};
      return doc;
    }
    return parseDocument(f.name,bytes,progress);
  },
  acceptDocument:async(doc,_file,fenceOk)=>{
    if(!fenceOk())throw Error('The project changed while reading. Press Retry to add it to the current project.');
    if(sources.length>=4)throw Error('Keep at most four sources in one project. Remove one, then Retry.');
    const native=(doc as ParsedDocument&{nativeSource?:Source}).nativeSource;
    const source=native??{name:doc.fileName,title:doc.title,authors:doc.authors,chapters:doc.chapters.map(c=>c.title),hash:doc.contentHash,
      text:doc.text,pages:doc.format==='PDF'?doc.chapters.map((c,i)=>({number:i+1,text:c.text,ocr:false})):[],path:null};
    sources.push(source);
    try{
      renderSources();await saveProject();
    }catch(err){
      // Roll back so Retry re-accepts instead of reporting a duplicate.
      const at=sources.indexOf(source);if(at>=0)sources.splice(at,1);
      renderSources();throw err;
    }
    status.textContent='Added to your library. Ask a question, summarize, read aloud, or open the reader.';
    return async()=>{
      const at=sources.indexOf(source);if(at>=0)sources.splice(at,1);
      renderSources();await saveProject();
    };
  },
  knownHashes:()=>new Set(sources.map(s=>s.hash).filter((x):x is string=>!!x)),
  actionsFor:(doc,file)=>[
    {label:'Ask about this',run:()=>{question.value='About “'+doc.title+'”: ';contextScope.value='loaded';updateQuestionCount();showView('chat');question.focus();status.textContent='Question prepared. It stays local until you choose Ask.';}},
    {label:'Summarize',run:()=>{question.value='Summarize “'+doc.title+'”. List main points and cite sources. Say that this covers selected excerpts.';contextScope.value='loaded';updateQuestionCount();showView('chat');status.textContent='Summary prepared. Choose Ask local AI when ready — nothing has been sent.';}},
    ...(doc.kind==='audio'&&file?[{label:'Transcribe locally',run:()=>{
      status.textContent='Transcribing with the local engine on this device…';
      void (async()=>{
        try{
          const {transcribeAudio,transcriptionToMarkdownNote}=await import('./transcription');
          const result=await transcribeAudio({audio:file,filename:file.name});
          if(!result.text)throw Error('No speech detected in this audio.');
          await captureDaily('\n\n'+transcriptionToMarkdownNote(result,doc.title));
          status.textContent='Transcript saved as a note in today’s project.';
        }catch(err){
          status.textContent='Local transcription did not run ('+String(err).replace(/^Error:\s*/,'')
            +'). The receipt above is metadata and chapters only; nothing was uploaded.';
        }
      })();
    }}]:[]),
    {label:'Read aloud',run:()=>{readAloudDraft({text:doc.text.slice(0,200000),voiceIndex:speechVoice.value,synth:('speechSynthesis'in window)?window.speechSynthesis:null,onStatus:m=>{status.textContent=m;}});}},
    {label:'Save as note',run:()=>{void captureDaily('\n\n# '+doc.title+(doc.authors.length?' — '+doc.authors.join(', '):'')+'\n\n'+doc.text.slice(0,60000)).then(()=>{status.textContent='Saved as a note in today’s project.';}).catch(e=>{status.textContent=String(e).replace(/^Error:\s*/,'');});}},
    {label:'Open reader',run:()=>{const source=sources.find(s=>s.hash===doc.contentHash);if(source)reader.open(source);else status.textContent='Open it from the library list below.';}},
  ],
  notify:message=>{status.textContent=message;},
});
installWindowDropGuard(files=>{showView('documents');documentIntake.addFiles(files);});

section('chat','Chat',workflowButtons(()=>({sources,draft:draft.value}),(text,scope)=>{question.value=text;contextScope.value=scope;updateQuestionCount();autosave();},text=>status.textContent=text,()=>!busy),h('div',{class:'section-heading'},h('h2',{text:'Chat'}),h('p',{class:'hint',text:'Ask, explore your documents, or start a draft. This workspace runs on your computer.'})),conversation,h('div',{class:'quick-tasks'},button('Summarize PDF',a=>task(a,'Summarize the loaded document excerpts. List main points and cite sources. Say that this covers selected excerpts.',1)),button('Write a letter',a=>task(a,`Write a clear letter about: ${question.value.trim()||'my request'}. Use placeholders for unknown names or dates.`)),button('Compare documents',a=>task(a,'Compare the loaded documents. Cite evidence from each and identify gaps.',2))),followupHost,h('div',{class:'composer'},contextScope,question,questionCount,replyLength,h('p',{class:'hint',text:'Questions: up to 10,000 UTF-8 bytes. Long responses aim for 1,700 words; actual length varies. Long mode uses more memory and can take several minutes. Continue appends the next part to your draft.'}),h('div',{class:'row'},attach,button('Ask local AI',ask,'Thinking locally'),button('Continue to next part',async a=>{if(!history.length)throw Error('Start a conversation first.');question.value='Continue the previous answer with the next part. Pick up from its ending without repeating earlier material.';await ask(a,true);},'Continuing locally'),button('Export chat',async()=>{if(!history.length)throw Error('Start a conversation first.');const {serializeChatToMarkdown}=await import('./chat-export');const md=serializeChatToMarkdown(name.value||'Conversation',history,sources);const blob=new Blob([md],{type:'text/markdown;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${(name.value.trim()||'Conversation').replace(/[\\/:*?"<>|]/g,'_')}-notes.md`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);status.textContent='Exported conversation as Markdown note.';}))),h('p',{class:'hint',text:'Ctrl+Enter to send · Sources and citations appear below each answer.'}),evidenceList);
let nativeMusic:Awaited<ReturnType<typeof attachDesktopSpotube>>;
let audioStudio:ReturnType<typeof createAudioStudio>;
/** A AnF switch that is on unless turned off. The choice holds for this session even when storage fails. */
function anfSwitch(key:string){
 let memory:boolean|null=null;
 return {
  get:()=>{if(memory!==null)return memory;try{return localStorage.getItem(key)!=='0';}catch{return true;}},
  set:(on:boolean)=>{memory=on;try{localStorage.setItem(key,on?'1':'0');}catch{/* Holds for this session. */}},
 };
}
const anfWeather=anfSwitch('anf-anf-weather-on'),anfOnline=anfSwitch('anf-anf-online-on');
const musicHub=createMusicHub({notify:(message:string)=>{status.textContent=message;},beforePlay:async()=>{audioStudio?.stop();audioStudio?.hideDock();await nativeMusic?.suspend();await invoke('music_pause');}});

let anfTurn=0;
const jarvisActionContext: JarvisActionContext = {
    switchView:view=>showView(view),
    pauseMusic:()=>{musicHub.suspend();audioStudio?.stop();void nativeMusic?.suspend();void invoke('music_pause');},
    playMusic:()=>{void musicHub.play();},
    nextTrack:()=>{void musicHub.step(1);},
    previousTrack:()=>{void musicHub.step(-1);},
    getCurrentTrack: () => musicHub.getCurrentTrack?.() ?? null,
    seekRelative: seconds => musicHub.seekRelative(seconds),
    seekToStart: () => musicHub.seekToStart(),
    seekTo: seconds => musicHub.seekTo(seconds),
    getMusicLibrary: () => musicHub.getLibraryTracks?.() ?? [],
    setMusicVolume:change=>musicHub.changeVolume(change),
    getMusicVolume:()=>musicHub.getVolume(),
    getMusicMuted:()=>musicHub.isMuted(),
    // Weather (Open-Meteo, sent the city) and online lookups (Wikipedia, dictionary, currency rates and the rest) are on
    // by default, the owner's choice of 22 Nov 2026. "turn off weather" / "turn off online lookups" stores '0' and stops them.
    weatherEnabled:anfWeather.get,
    setWeatherEnabled:anfWeather.set,
    useFahrenheit:()=>anfUseFahrenheit(navigator.language),
    onlineLookupsEnabled:anfOnline.get,
    setOnlineLookupsEnabled:anfOnline.set,
    // Weather from Open-Meteo, only when asked. No place named: the last place asked about, kept on this device.
    getWeather:async (place,day)=>{
     const key='anf-kevo-weather-place';
     let saved:string|null=null;try{saved=localStorage.getItem(key);}catch{/* No saved place. */}
     const where=place?.trim()||saved;
     if(!where)return null;
     const summary=await fetchWeather(where,{fahrenheit:anfUseFahrenheit(navigator.language),day});
     try{localStorage.setItem(key,where);}catch{/* Next time AnF asks again. */}
     return summary;
    },
    // Air quality from Open-Meteo, only when asked. Same last place as weather, kept on this device.
    getAirQuality:async (place)=>{
     const key='anf-kevo-weather-place';
     let saved:string|null=null;try{saved=localStorage.getItem(key);}catch{/* No saved place. */}
     const where=place?.trim()||saved;
     if(!where)return null;
     const summary=await fetchAirQuality(where);
     try{localStorage.setItem(key,where);}catch{/* Next time AnF asks again. */}
     return summary;
    },
    searchMusic:async (query:string)=>{
      showView('music');
      return await musicHub.searchAndPlay(query);
    },
    // "play X on YouTube" / "open YouTube": Music Hub's embed, which needs the Music view showing to play.
    playYouTube:async (query)=>{showView('music');return musicHub.playYouTube(query);},
    searchMusicFailure:()=>musicHub.getSearchMusicFailure?.()??null,
    listPlaylists:()=>musicHub.listPlaylists(),
    createPlaylist:async (name,query)=>musicHub.createPlaylist(name,query),
    addTrackToPlaylist:async (trackQuery,playlistName)=>musicHub.addTrackToPlaylist(trackQuery,playlistName),
    playPlaylist:async (name)=>musicHub.playPlaylist(name),
    playTracks:async (metas)=>musicHub.playTracks(metas),
    queueTrack:async (query,next)=>musicHub.queueTrack(query,next),
    getUpcoming:(limit)=>musicHub.getUpcoming(limit),
    clearQueue:()=>musicHub.clearQueue(),
    setPlaybackSpeed:(change)=>musicHub.setPlaybackSpeed(change),
    playLikedMix: () => musicHub.playLikedMix(),
    setCurrentTrackLiked:(liked)=>musicHub.setCurrentTrackLiked(liked),
    getLikedCount:()=>musicHub.getLikedCount(),
    setCurrentTrackHidden:(hidden,days)=>musicHub.setCurrentTrackHidden(hidden,days),
    getHiddenCount:()=>musicHub.getHiddenCount(),
    getPreviousTrack: () => musicHub.getPreviousTrack(),


    getPlaybackSpeed:()=>musicHub.getPlaybackSpeed(),
    setShuffle:(on)=>musicHub.setShuffle(on),
    setRepeat:(mode)=>musicHub.setRepeat(mode),
    getPlaybackModes:()=>musicHub.getPlaybackModes(),
    getListeningStats:()=>musicHub.getListeningStats(),
    // Lyrics for the current track (or a named song) from LRCLIB, the Music Hub's provider. Null when it has none.
    getLyricsForTrack:async (track)=> (await fetchOnlineLyrics(track)) ?? null,
    searchVault:async (query:string)=>{
      const {summarizeVaultSearch,summarizeVaultNames,hasSearchOperators}=await import('./vault-search');
      showView('home');
      void studio.open();
      // Indexed first: the vault FTS5 index (draft, history and source text)
      // or the legacy list search answers in one call. The old path loaded
      // up to 200 whole projects over IPC — draft plus sources — and built
      // a BM25 index in JS for every question. That full scan stays only
      // where the index cannot answer: operator filters (tag:, read:> …),
      // or no indexed hit at all (legacy list search is whole-phrase and
      // does not see source text, so a miss there is not proof).
      if(query.trim()&&!hasSearchOperators(query)){
        await saveProject().catch(()=>{/* search what is saved */});
        const hits=await invoke<Entry[]>('workspace_list_projects',{query}).catch(()=>[] as Entry[]);
        if(hits.length)return summarizeVaultNames(hits.map(e=>e.name),query,5);
      }
      const list=await invoke<Entry[]>('workspace_list_projects',{query:''});
      const notes:{id:string;name:string;draft:string;sources:{name:string;text:string;reading?:{offset:number}|null}[]}[]=[];
      let chars=0;
      for(const entry of list.slice(0,200)){
        const p=entry.id===projectId
          ?{id:projectId,name:name.value,draft:draft.value,sources}
          :await invoke<Project>('workspace_load_project',{id:entry.id});
        notes.push({id:p.id,name:p.name,draft:p.draft,sources:(p.sources||[]).map(s=>({name:s.name,text:s.text||'',reading:s.reading||null}))});
        chars+=p.draft.length;
        if(chars>4_000_000)break;
      }
      return summarizeVaultSearch(notes,query,5);
    },
    openQuickCapture:()=>{
      showView('home');
      quickNote.open();
    },
    saveQuickNote:async text=>captureDaily(`\n\n[AnF Note] ${text}`),
    // "in my packing note, add sunscreen after towels": saved only when one note and one line match (anf-note-insert.ts).
    insertInNote:async req=>{
      const {matchNotes,insertAfterLine}=await import('./jarvis/voice/anf-note-insert');
      await saveProject();
      const entries=await invoke<Entry[]>('workspace_list_projects',{query:''});
      const hits=matchNotes(entries.map(e=>e.name),req.note);
      if(hits.length===0)return {kind:'no-note',note:req.note};
      if(hits.length>1)return {kind:'many-notes',names:hits.map(i=>entries[i].name)};
      const p=await invoke<Project>('workspace_load_project',{id:entries[hits[0]].id});
      const out=insertAfterLine(p.draft||'',req.anchor,req.text);
      if(out.kind==='no-anchor')return {kind:'no-anchor',note:p.name,anchor:req.anchor};
      if(out.kind==='many-anchors')return {kind:'many-anchors',note:p.name,anchor:req.anchor,lines:out.lines};
      p.draft=out.draft;
      const saved=await invoke<Project>('workspace_save_project',{project:p,expectedRevision:p.revision});
      if(saved.id===projectId){draft.value=saved.draft;projectRevision=saved.revision;lastSavedSignature=JSON.stringify(snapshot());writing?.refresh(projectId);}
      await refreshProjects();
      return {kind:'inserted',note:p.name,text:req.text,anchor:req.anchor};
    },
    openApp:name=>invoke<string>('open_installed_app',{name}),
    // AnF's own short, streamed answer: no document instructions or project memory, and its own cancel,
    // so it is quick and never interrupts (or is interrupted by) work in the other views.
    askAI:async(query,options)=>{
      const id=++anfTurn;
      const runId=`run-${Date.now().toString(36)}-${id}`;
      // The voice agent's spoken yes/no travels with the request: the desk
      // copies context fields, so this context never sees the agent's own
      // door, and without these a model-chosen clear would only be refused.
      const actionContext:JarvisActionContext={...jarvisActionContext,requestApproval:options?.requestApproval,pendingApproval:options?.pendingApproval,recordUndo:options?.recordUndo};
      const trace=(span:string,fields:Record<string,unknown>={})=>anfTraceLog('trace',{run_id:runId,span,...fields});
      // HUD live status: the same facts the traces record, pushed as they
      // happen (no new logging, no extra calls). The model name is the
      // select's own label for the profile really being sent.
      const hudModel=()=>model.selectedOptions[0]?.textContent?.split('·')[0].trim()||model.value;
      // Counted on the shared run: a retry or compound subrequest adds up.
      const hudThinking=(extra:Partial<AnFRunStatus>={})=>{if(id===anfTurn)anfRunStatus.modelCalled({phase:'thinking',model:hudModel(),...extra});};
      const hudTool=(tool:string)=>{if(id===anfTurn)anfRunStatus.update({phase:'tool',tool});};
      // Parts are buffered per attempt and flushed only for the accepted
      // attempt, so a discarded "I can't" is never spoken before a retry.
      // Everything actually sent is remembered: the desk speaks only the
      // unspoken rest of the final text, so a loop answer must be sent
      // once and the returned text must start with what was already said.
      let parts:string[]=[];
      const sent:string[]=[];
      const send=(part:string)=>{sent.push(part);options?.onPart?.(part);};
      let streaming=false;
      const off=await listen<{id:number;text:string}>('anf-reply-part',e=>{
        if(e.payload.id!==id)return;
        if(streaming)send(e.payload.text);else parts.push(e.payload.text);
      });
      try{
        // Two-tier disclosure first (anfTieredTools): a clearly
        // conversational/reasoning turn sends the identical core-only block
        // (no new schema prefill, prefix stays cached); an action turn sends
        // the pruned narrow set (~800 tokens, not the full ~7,800) folded
        // into the session block. Only a reply that recognisably cannot
        // act, or names a tool that does not exist, retries broader and
        // finally the full list (conversation escalates core -> narrow ->
        // broad -> full) -- escalation is conditional on that refusal
        // being recognisable, which the canonical refusal line in the
        // compact prompt and needsBroaderTools exist to make likely. An
        // action request matching almost nothing still starts broad
        // instead of guessing; a conversation turn never does -- that was
        // the slowest path of all (32 schemas for a question needing
        // none). The ladder and each attempt's block come from the shared
        // anfToolLadder/anfLadderAttemptTools helpers (also used by the
        // perf harness): attempt 0 reuses the tiered first block only
        // when the ladder starts narrow, never for a broad start.
        let res:AnFAskReply|string='';
        const history=options?.history??[];
        const first=await anfPrompt(query,history);
        let accepted=first;
        const limits=anfToolLadder(first,options?.answerOnly);
        for(let attempt=0;attempt<limits.length;attempt++){
          if(id!==anfTurn){trace('verdict',{verdict:'abandoned'});return {text:'',actionName:'abandoned'};}
          parts=[];
          const attemptTools=anfLadderAttemptTools(anfToolSession,query,history,first,limits,attempt);
          const prompt={...first,tools:attemptTools.tools,names:attemptTools.names,topScore:attemptTools.topScore,tier:attemptTools.tier};
          // Last attempt (or answer-only) cannot retry, so stream it live —
          // unless a price lookup is on offer. Model words spoken beside a
          // price were never boundary-checked ("good time to sell" could
          // land right before the number), so they are held until the calls
          // are known and dropped if a price ran: deterministic speech only.
          streaming=attempt===limits.length-1&&!prompt.tools.some(t=>isAnFPriceAction(t.function.name));
          if(id!==anfTurn){trace('verdict',{verdict:'abandoned'});return {text:'',actionName:'abandoned'};}
          accepted=prompt;
          const modelStarted=Date.now();
          hudThinking({attempt:attempt+1,attempts:limits.length,round:undefined,maxRounds:undefined});
          res = await invoke<AnFAskReply | string>('anf_ask',{
            id,
            query:options?.answerOnly?query+ANSWER_ONLY_NOTE:query,
            history:options?.history??[],
            model:model.value,
            tools:prompt.tools,system:prompt.system,memory:prompt.memory,
          });
          trace('model',{attempt,tools:prompt.tools.length,ms:Date.now()-modelStarted,tool_calls:typeof res==='string'?0:(res.tool_calls?.length??0)});
          if(typeof res==='string'||options?.answerOnly||!needsBroaderTools(res))break;
        }
        if(id!==anfTurn){trace('verdict',{verdict:'abandoned'});return {text:'',actionName:'abandoned'};}
        // A price call nobody offered never runs: its model words may
        // already have streamed, so no deterministic price may follow them.
        if(typeof res!=='string'&&res.tool_calls)res.tool_calls=res.tool_calls.filter(c=>!isAnFPriceAction(c.name)||accepted.tools.some(t=>t.function.name===c.name));
        const priceCall=typeof res!=='string'&&!options?.answerOnly&&!!res.tool_calls?.some(c=>isAnFPriceAction(c.name));
        if(!priceCall)for(const part of parts)send(part);
        parts=[];
        if (typeof res === 'string'){trace('verdict',{verdict:'answered'});return res;}
        if (res.tool_calls && res.tool_calls.length > 0 && !options?.answerOnly) {
          // The bounded tool-result loop, only where it earns its extra
          // local-model calls: the words ask for synthesis and every first
          // call is a data tool. Commands and plain lookups keep the
          // speak-and-stop path below and pay nothing (anf-tool-loop.ts).
          if(wantsAnFToolLoop(query)&&res.tool_calls.every(c=>isLoopDataTool(c.name))){
            streaming=false;
            const loop=await runAnFToolLoop({
              firstCalls:res.tool_calls,
              onRound:(round,maxRounds)=>{if(id===anfTurn)anfRunStatus.update({round,maxRounds});},
              isCancelled:()=>id!==anfTurn,
              execute:async call=>{
                hudTool(call.name);
                const t=Date.now();
                const r=await executeAnFAction(call.name,call.arguments,actionContext);
                trace('tool',{tool:call.name,risk:anfActionRisk(call.name),status:r.status,verified:r.verified,ms:Date.now()-t});
                return r;
              },
              ask:async({toolData,toolsOff,step})=>{
                parts=[];
                // Only the data tools already in this request's pruned set:
                // no bigger prompt, and no action tool is even offered.
                const dataTools=accepted.tools.filter(t=>isLoopDataTool(t.function.name));
                const tools=toolsOff||dataTools.length===0?undefined:dataTools;
                const t=Date.now();
                hudThinking();
                const reply=await invoke<AnFAskReply|string>('anf_ask',{
                  id,query,history:options?.history??[],model:model.value,
                  tools,system:accepted.system,memory:accepted.memory,toolData,
                });
                trace('model',{step,tools:tools?.length??0,tools_off:toolsOff,ms:Date.now()-t,tool_calls:typeof reply==='string'?0:(reply.tool_calls?.length??0)});
                parts=[]; // intermediate sentences are never spoken; the final text is sent once
                return reply;
              },
            });
            trace('verdict',{verdict:loop.verdict,rounds:loop.rounds,model_calls:loop.modelCalls,tools:loop.toolNames,unresolved:loop.unresolved,grounded:loop.receipt.grounded,ungrounded_count:loop.receipt.ungroundedNumbers.length,tool_data_chars:loop.receipt.toolDataChars,score:loop.receipt.score});
            if(loop.verdict==='cancelled'||id!==anfTurn)return {text:'',actionName:'abandoned'};
            const loopText=guardAnFSpeech('ai_conversation',loop.text);
            if(loopText)send(loopText);
            return {
              text:sent.join(' ').trim()||loopText,
              actionName:loop.toolNames.join('+')||'ai_conversation',
              status:loop.results.some(r=>r.status==='failure')?'failure':'success',
              verified:loop.results.length>0&&loop.results.every(r=>r.verified===true),
              reason:loop.verdict==='answered'?undefined:loop.verdict.toUpperCase().replace(/-/g,'_'),
            };
          }
          hudTool(res.tool_calls.map(c=>c.name).join(' + '));
          const executed = await executeAnFToolCalls(res.tool_calls, actionContext, send, span=>trace('tool',span));
          trace('verdict',{verdict:'action',tools:res.tool_calls.map(c=>c.name),status:executed.status});
          const fullText = priceCall ? executed.speechReply : [res.text, executed.speechReply].filter(Boolean).join(' ').trim();
          return {
            text: priceCall ? executed.speechReply : fullText || executed.speechReply || res.text || '',
            actionName: executed.actionName,
            status: executed.status,
            verified: executed.verified,
            reason: executed.reason,
            error: executed.error,
          };
        }
        trace('verdict',{verdict:'answered'});
        return { text: res.text || '', actionName: 'ai_conversation' };
      }
      finally{off();}
    },
    cancelAI:()=>{anfTurn++;void invoke('anf_cancel');},
    rememberFact:async(fact,category)=>rememberFact(fact,category),
    listFacts:async query=>listFacts(query),
    deleteFact:async id=>deleteFact(id),
    clearFacts:async()=>clearFacts(),
    createReminder:async(message,triggerAt,recurring)=>createReminder(message,triggerAt,recurring),
    listReminders:async includeFired=>listReminders(includeFired),
    cancelReminder:async id=>cancelReminder(id),
    snoozeNextReminder:async minutes=>snoozeNextReminder(minutes),
    clearReminders:async()=>clearReminders(),
    getBriefing:async()=>{
      const {JarvisExecutive,scheduleBriefingData}=await import('./jarvis/jarvis-executive');
      const {loadReadingQueue}=await import('./article-publishing');
      const {fetchSystemTelemetry}=await import('./jarvis/connectors/system-connector');
      // Read-health, alarms and daily briefing from the same read: a failed or stale read is no schedule, not "not scheduled".
      const reminderRead=await listRemindersWithHealth().catch(()=>null);
      let pendingReading:number|null=null;
      try{pendingReading=loadReadingQueue().length;}catch{}
      const projectList=await invoke<Entry[]>('workspace_list_projects',{query:''}).catch(()=>null);
      const telemetry=await fetchSystemTelemetry().catch(()=>null);
      const exec=new JarvisExecutive();
      const b=await exec.generateBriefing({voiceEnabled:false},{
        // A failed read is not available, never a measured zero or "operational".
        vault:projectList==null?undefined:{totalNotes:projectList.length},
        reading:pendingReading==null?undefined:{pendingItems:pendingReading},
        schedule:scheduleBriefingData(reminderRead==null||reminderRead.problem?null:reminderRead.items),
        system:telemetry==null?undefined:{audioEngineStatus:telemetry.audioEngineStatus,memoryUsedMb:telemetry.memoryUsedMb,cpuLoadPct:telemetry.cpuLoadPct}
      });
      return `${b.greeting} ${b.summary}`;
    },
    getVaultNoteCount:async()=>{
      // A failed read is not available, never a verified zero.
      const list=await invoke<Entry[]>('workspace_list_projects',{query:''}).catch(()=>null);
      return list==null?null:list.length;
    },
    scheduleDailyBriefing:async(timeStr:string)=>scheduleDailyBriefing(timeStr),
    getDailyBriefingSchedule:async()=>getDailyBriefingSchedule(),
    cancelDailyBriefing:async()=>cancelDailyBriefingSchedule(),
    getActiveModel: () => workingEngineProfile==='balanced'?'Qwen3.5 4B · always-on brain (2.9 GB)':'DeepSeek V4 Pro · Qwen3.5 9B Uncensored (5.8 GB)',
    setFloatBadge: (badge: string) => { void invoke('anf_hud_set_badge', { badge }).catch(() => {}); },
    searchWeb:async query=>{await invoke('open_url',{url:'https://www.google.com/search?q='+encodeURIComponent(query)});},
    openUrl:async url=>{await invoke('open_url',{url});}
};
let jarvisDesk:ReturnType<typeof createJarvisCommandDesk>|undefined;
function getJarvisCommandDesk():ReturnType<typeof createJarvisCommandDesk>{
  if(!jarvisDesk){
    jarvisDesk=createJarvisCommandDesk({
      onNotify:msg=>{status.textContent=msg;},
      // AnF's log: a file in AnF's data folder on this PC, never sent anywhere.
      log:{append:entry=>invoke('anf_log_append',{entry}),save:()=>invoke<string>('anf_log_save'),openFolder:()=>invoke('anf_log_open_folder')},
      voiceActionContext:jarvisActionContext,
      activeModel: () => workingEngineProfile==='balanced'?'Qwen3.5 4B · always-on brain (2.9 GB)':'DeepSeek V4 Pro · Qwen3.5 9B Uncensored (5.8 GB)',
    });
    jarvisDesk.listener.addStateListener((listening:boolean)=>{
      // Keep-alive lives only while listening (AGENTS.md rule 4: push,
      // not polling): start it on the listening event, clear it on stop.
      if(listening){warmAnFModel();startKeepAlive();}
      else stopKeepAlive();
    });
    if(jarvisDesk.listener.getListeningState()){
      warmAnFModel();
    }
  }
  return jarvisDesk;
}
void listen<AnFReminder>('anf://reminder-triggered', async (event) => {
  const rem = event.payload;
  if (rem && rem.message && rem.message.toLowerCase().includes('briefing')) {
    const summary = jarvisActionContext.getBriefing ? await jarvisActionContext.getBriefing() : 'Daily briefing ready, sir.';
    status.textContent = `Daily Briefing: ${summary}`;
  } else if (rem && rem.message) {
    status.textContent = `Reminder: ${rem.message}`;
  }
});
void listen<{ title: string; message: string }>('anf://reminder-alert', (event) => {
  const alert = event.payload;
  if (alert && alert.message) {
    status.textContent = `${alert.title || 'Reminder'}: ${alert.message}`;
  }
});
lazySection('jarvis','AnF',panel=>{panel.append(getJarvisCommandDesk().root);});
section('documents','Documents',h('h2',{text:'Your source material'}),h('p',{class:'hint',text:'Drop or add books (PDF, MOBI, AZW3, PRC, EPUB, FB2, CBZ, DjVu), documents (DOCX, ODT, HTML, Markdown, TXT, RTF), ZIP archives of documents, audio (M4B, MP3, M4A, OGG, OPUS, WAV, FLAC) and images (JPG, PNG, WebP). Up to four sources, read locally — nothing is uploaded. DRM-protected books are refused honestly. PDFs support 600 pages, 50 MB per file (200 MB audio), and 2 MB of extracted text. Answers use selected excerpts; scanned text may contain OCR errors. DjVu reads only a plain text layer — compressed-text DjVu gets a metadata-only receipt.'}),documentIntake.root,file,webResearch,h('div',{class:'row'},url,button('Read webpage',async active=>{await addWebSource(url.value,active);})),opds.root,libraryControls(sourceList),sourceList);
section('writing','Writing',h('h2',{text:'Writing'}),title,writing.root,h('div',{class:'row'},button('Improve clarity and flow',a=>task(a,'Edit the current draft for clarity and natural flow. Preserve facts, meaning, and the writer’s voice.')),button('Review writing style',a=>task(a,'Review the current draft. Identify vague, repetitive, impersonal, or unsupported language. Suggest specific improvements.'))),h('p',{class:'hint',text:'For long drafts, select a section of up to about 500 words. Suggestions never replace your draft until you accept them.'}),h('div',{class:'export-tools'},exportFormat,button('Export writing',async()=>{if(!draft.value.trim()){status.textContent='Write or generate text first.';return;}if(exportFormat.value==='pdf'){printDraftPdf();return;}if(exportFormat.value==='article-html'){const {parseFrontmatter,exportArticleHtml}=await import('./article-publishing');const {metadata,body}=parseFrontmatter(draft.value);if(!metadata.title||metadata.title==='Untitled Draft')metadata.title=title.value||'Untitled Draft';const html=exportArticleHtml({id:projectId||'draft',metadata,markdown:body,updatedAt:Date.now()});status.textContent=`Saved: ${await invoke<string>('workspace_save',{title:(metadata.title||title.value)+'-article',text:html,format:'html'})}`;return;}if(exportFormat.value==='article-rss'){const {parseFrontmatter,exportArticleRss}=await import('./article-publishing');const {metadata,body}=parseFrontmatter(draft.value);if(!metadata.title||metadata.title==='Untitled Draft')metadata.title=title.value||'Untitled Draft';const rss=exportArticleRss({title:name.value||'My Publication',link:'https://localhost/publications',description:'Published from AnF Workspace',author:metadata.author},[{id:projectId||'draft',metadata,markdown:body,updatedAt:Date.now()}]);status.textContent=`Saved: ${await invoke<string>('workspace_save',{title:(name.value||'publication')+'-feed',text:rss,format:'xml'})}`;return;}status.textContent=`Saved: ${await invoke<string>('workspace_save',{title:title.value,text:draft.value,format:exportFormat.value})}`;}),button('Open saved documents',async()=>{await invoke('workspace_launch',{app:'documents'});})),h('details',{},h('summary',{text:'Read this draft aloud'}),speechVoice,button('Read aloud',async()=>readAloud()),button('Stop reading',async()=>stopReading())));
function getAudioStudio():ReturnType<typeof createAudioStudio>{
  if(!audioStudio){
    audioStudio=createAudioStudio(message=>{status.textContent=message;},undefined,{convert:async(id,blob,format,preset)=>{if(blob.size>16_000_000)throw Error('Native conversion accepts files up to 16 MB.');return invoke<string>('audio_convert',{id,bytes:Array.from(new Uint8Array(await blob.arrayBuffer())),format,preset});},cancel:async id=>{await invoke('audio_conversion_cancel',{id});}},async()=>{musicHub.suspend();await nativeMusic?.suspend();await invoke('music_pause');},async(name,content)=>{try{const savedPath=await invoke<string>('workspace_save',{title:name.replace(/\.md$/,''),text:content,format:'md'});status.textContent=`Transcript saved to documents: ${savedPath}`;}catch{await captureDaily(`\n\n${content}`);status.textContent=`Transcript appended to daily note (${name}).`;}});
  }
  return audioStudio;
}
void attachDesktopSpotube(musicHub.root,()=>{musicHub.suspend();audioStudio?.stop();audioStudio?.hideDock();},text=>{status.textContent=text;},()=>showView('music')).then(player=>{nativeMusic=player;}).catch(e=>{status.textContent=String(e);});
lazySection('workflow','Workflow Path',panel=>{panel.append(createWorkflowPathPanel(text=>{status.textContent=text;}).root);});
section('music','Music Hub',musicHub.root);
lazySection('listening','Listening Place',panel=>{panel.append(createListeningPlacePanel(text=>{status.textContent=text;}).root);});
lazySection('audio','Audio Studio',panel=>{panel.append(getAudioStudio().root);});

// AnF micro-pill in the top bar. It shows only what Rust's `anf://state` event says (AGENTS.md rule 4:
// no polling); clicking turns AnF's microphone on or off, as on the AnF view.
const anfPillLabel=h('span',{class:'anf-micro-label',text:'AnF'});
const anfPill=h('button',{type:'button',class:'anf-micro-pill','data-state':'off','aria-label':'AnF: turn the microphone on or off',title:'AnF: click to turn the microphone on or off, then say "AnF"'},h('span',{class:'anf-micro-dot','aria-hidden':'true'}),anfPillLabel) as HTMLButtonElement;
const anfPillText:Record<string,string>={off:'AnF',sleeping:'AnF',idle:'AnF · ready',listening:'Listening…',thinking:'Thinking…',speaking:'Speaking…',alert:'AnF · needs you'};
void listen<{state:string}>('anf://state',event=>{const state=event.payload?.state;if(!state||!(state in anfPillText))return;anfPill.dataset.state=state;anfPillLabel.textContent=anfPillText[state];}).catch(()=>{});

// AnF's fixed instructions come first and never change, so llama-server keeps them in its prompt
// cache; remembered facts follow in their own message. Tools are disclosed in two tiers
// (anfTieredTools): conversation turns send one identical core-only block, so no schema is
// disclosed and the prefix stays cached; action turns send the per-query pruned narrow set (the
// full list measured ~7,800 tokens and made routine calls take minutes on an 8 GB laptop) folded
// into an append-only session block, so already-disclosed schemas keep their prompt positions
// instead of re-prefilling whenever the per-query set changes. The warm-up below (empty query)
// warms the core block every conversation turn sends. Broad/full retries bypass both tiers.
const anfToolSession=createAnFToolSession();
async function anfPrompt(query='',history:{role:string;text:string}[]=[]){
 const facts=await listFacts().catch(()=>[]);
 // First-attempt block only; retry rungs (narrow session superset after
 // a conversation-tier refusal, broad, full) come from
 // anfLadderAttemptTools in askAI. System/memory are identical on
 // every rung, so they are built once here.
 const selection=anfTieredTools(anfToolSession,query,history);
 return {tools:selection.tools,names:selection.names,rankedNames:selection.rankedNames,pruned:selection.pruned,topScore:selection.topScore,tier:selection.tier,system:getAnFSystemPrompt(undefined,{compact:true}),memory:getAnFMemoryPrompt(facts)||undefined};
}

// Loads the model and reads the prompt once, so the first question only reads itself (48 s less in CI).
// One warm at a time: a slow warm must not stack the next one behind it
// (Rust also skips warming while an answer is in flight).
let warmInFlight=false;
function warmAnFModel(){
 if(warmInFlight)return;
 warmInFlight=true;
 void (async()=>{try{const p=await anfPrompt();await invoke('anf_preload_model',{model:model.value,tools:p.tools,system:p.system,memory:p.memory});}catch{}finally{warmInFlight=false;}})();
}
// Keep-alive: while listening, re-touch the brain every 4 minutes so its
// pages and prompt cache stay resident instead of paging out between asks.
// Started/cleared by the listener's state events above, never left running.
let keepAliveTimer:ReturnType<typeof setInterval>|undefined;
function startKeepAlive(){keepAliveTimer??=setInterval(warmAnFModel,240000);}
function stopKeepAlive(){if(keepAliveTimer!==undefined){clearInterval(keepAliveTimer);keepAliveTimer=undefined;}}

anfPill.addEventListener('click',()=>{
 const desk=getJarvisCommandDesk();
 if(desk.listener.getListeningState()){
  desk.listener.stop();
  desk.speaker.stop(); // as on the AnF view: microphone off also stops AnF talking
 }else{
  desk.listener.start();
 }
});
const appearance=h('select',{'aria-label':'Appearance'},h('option',{value:'dark',text:'Dark'}),h('option',{value:'light',text:'Light'}),h('option',{value:'system',text:'Follow Windows'})) as HTMLSelectElement;
const textSize=h('select',{'aria-label':'Text size'},h('option',{value:'normal',text:'Standard text'}),h('option',{value:'large',text:'Larger text'})) as HTMLSelectElement;
function applyAppearance(){root.setAttribute('data-theme',appearance.value);root.setAttribute('data-text-size',textSize.value);try{window.localStorage.setItem('coucou-appearance',JSON.stringify({theme:appearance.value,size:textSize.value}));}catch{}}
try{const prefs=JSON.parse(window.localStorage.getItem('coucou-appearance')||'{}');appearance.value=['dark','light','system'].includes(prefs.theme)?prefs.theme:'system';textSize.value=prefs.size==='large'?'large':'normal';}catch{appearance.value='system';textSize.value='normal';}
appearance.addEventListener('change',applyAppearance);textSize.addEventListener('change',applyAppearance);applyAppearance();
const linkAddress=h('input',{'aria-label':'This PC Wi-Fi IPv4 address',placeholder:'PC Wi-Fi IPv4 address, e.g. 192.168.1.20'});
const linkNotice=h('p',{class:'hint',text:'Same Wi-Fi only. Find your IPv4 address in Windows Settings → Network & internet → Wi-Fi → Properties. Keep the pairing code private: it grants access to saved conversations.'});
let linkPanelEl:HTMLDetailsElement|undefined;
const settingsCatBtns=new Map<string,HTMLButtonElement>();
const settingsPanels=new Map<string,HTMLElement>();
let clearModelSnapshot:(()=>void)|undefined;
function selectSettingsCategory(catId:string){
  ensureViewBuilt('settings');
  for(const [id,btn] of settingsCatBtns)btn.setAttribute('aria-selected',id===catId?'true':'false');
  if(catId!=='ai')clearModelSnapshot?.();
  for(const [id,p] of settingsPanels)p.hidden=id!==catId;
}

lazySection('settings','Settings',panel=>{
  const koreaderSettings=loadKoreaderSettings();
  const koreaderServer=h('input',{type:'url','aria-label':'KOReader sync server URL',placeholder:'https://sync.example.com',value:koreaderSettings.serverUrl}) as HTMLInputElement;
  const koreaderUsername=h('input',{'aria-label':'KOReader sync username',placeholder:'Username',value:koreaderSettings.username,maxlength:128}) as HTMLInputElement;
  const koreaderUserkey=h('input',{type:'password','aria-label':'KOReader user key',placeholder:'User key (stored in the system secret store)',autocomplete:'new-password',maxlength:512}) as HTMLInputElement;
  const koreaderDevice=h('input',{'aria-label':'KOReader device name',placeholder:'Device name shown on the sync server',value:koreaderSettings.deviceName,maxlength:128}) as HTMLInputElement;
  const koreaderEnable=h('input',{type:'checkbox','aria-label':'Enable KOReader progress sync'}) as HTMLInputElement;
  koreaderEnable.checked=koreaderSettings.enabled;
  const koreaderKeyHint=h('p',{class:'hint',text:'User key is saved with the system secret store, not in your project files.'});
  function persistKoreader(){saveKoreaderSettings({enabled:koreaderEnable.checked,serverUrl:koreaderServer.value,username:koreaderUsername.value,deviceName:koreaderDevice.value});}
  koreaderEnable.addEventListener('change',persistKoreader);
  koreaderServer.addEventListener('change',persistKoreader);
  koreaderUsername.addEventListener('change',persistKoreader);
  koreaderDevice.addEventListener('change',persistKoreader);
  const koreaderPanel=h('details',{},h('summary',{text:'KOReader progress sync'}),h('p',{class:'hint',text:'Sync reading position with a KOReader kosync server (HTTPS). Bookmarks and highlights stay on this device unless you share document text between devices.'}),koreaderServer,koreaderUsername,koreaderUserkey,koreaderKeyHint,h('div',{class:'row'},button('Save user key',async()=>{await invoke('secret_set',{key:'koreader-userkey',value:koreaderUserkey.value});koreaderUserkey.value='';status.textContent='KOReader user key saved in the system secret store.';}),button('Clear user key',async()=>{await invoke('secret_clear',{key:'koreader-userkey'});status.textContent='KOReader user key cleared.';})),h('label',{class:'check-row'},koreaderEnable,' Enable progress sync'),koreaderDevice,h('p',{class:'hint',text:`Device id (stable on this install): ${koreaderSettings.deviceId}`}));
  const subsonicSettings=loadSubsonicSettings();
  const subsonicServer=h('input',{type:'url','aria-label':'Subsonic server address',placeholder:'https://music.example.com',value:subsonicSettings.server}) as HTMLInputElement;
  const subsonicUser=h('input',{'aria-label':'Subsonic username',placeholder:'Username',value:subsonicSettings.username,maxlength:128}) as HTMLInputElement;
  const subsonicPassword=h('input',{type:'password','aria-label':'Subsonic password',placeholder:'Password (stored in the system secret store)',autocomplete:'new-password',maxlength:512}) as HTMLInputElement;
  const subsonicHint=h('p',{class:'hint',text:'Connect your own Subsonic or Navidrome server. Search and streaming run in Rust; the password stays in the system secret store and never enters the page.'});
  const subsonicPanel=h('details',{},h('summary',{text:'Subsonic / Navidrome'}),subsonicHint,subsonicServer,subsonicUser,subsonicPassword,h('div',{class:'row'},button('Save password',async()=>{saveSubsonicSettings({server:subsonicServer.value,username:subsonicUser.value});await saveSubsonicPassword(subsonicPassword.value);subsonicPassword.value='';subsonicHint.textContent='Password saved. Use Test connection, then search in Music Hub → Subsonic.';}),button('Test connection',async()=>{const saved=saveSubsonicSettings({server:subsonicServer.value,username:subsonicUser.value});subsonicHint.textContent=await testSubsonic(saved.server,saved.username);}),button('Use Public Demo',async()=>{await connectDemoSubsonic();const cur=loadSubsonicSettings();subsonicServer.value=cur.server;subsonicUser.value=cur.username;subsonicHint.textContent='Connected to official Navidrome public demo (demo.navidrome.org).';})));
  subsonicServer.addEventListener('change',()=>saveSubsonicSettings({server:subsonicServer.value}));
  subsonicUser.addEventListener('change',()=>saveSubsonicSettings({username:subsonicUser.value}));
  const neuralReadAloud=h('input',{type:'checkbox','aria-label':'Use neural read-aloud in Reader'}) as HTMLInputElement;
  const neuralReadAloudHint=h('p',{class:'hint',text:'Requires an offline neural voice model. Not available yet.'});
  function refreshNeuralReadAloudSettings(){const available=neuralSpeechToggleAvailable();neuralReadAloud.disabled=!available;if(!available){neuralReadAloud.checked=false;neuralReadAloudHint.textContent='An offline neural voice model is not installed yet. This toggle unlocks when a Piper/Kokoro provider is registered (Phase 5).';}else{neuralReadAloud.checked=neuralSpeechEnabled();neuralReadAloudHint.textContent='Reader read-aloud uses cached neural audio when enabled. Falls back to the system voice if synthesis fails.';}}
  neuralReadAloud.addEventListener('change',()=>setNeuralSpeechEnabled(neuralReadAloud.checked));refreshNeuralReadAloudSettings();
  const phoneAI=h('input',{type:'checkbox','aria-label':'Allow Android to use offline AI'});
  const linkCode=h('textarea',{'aria-label':'Private pairing code',readonly:true,placeholder:'Sharing is off.'});
  const linkPanel=h('details',{},h('summary',{text:'Connect Android over Wi-Fi'}),linkNotice,linkAddress,h('label',{},phoneAI,' Allow Android to use this PC’s offline AI (applies when sharing starts)'),h('div',{class:'row'},button('Start sharing',async()=>{await saveProject();linkCode.value=await invoke<string>('link_start',{address:linkAddress.value,allowAi:phoneAI.checked});linkNotice.textContent='Sharing is on. Enter this code in Android Settings → Connect to Windows. Allow AnF on your private home network if Windows Firewall asks. Sync sends encrypted conversation data directly between your devices; no cloud account is needed.';}),button('Stop sharing',async()=>{await invoke('link_stop');linkCode.value='';linkNotice.textContent='Sharing stopped. All pairing codes from this session are revoked.';})),linkCode,button('Copy pairing code',async()=>{if(!linkCode.value)throw Error('Start sharing to create a pairing code.');await navigator.clipboard.writeText(linkCode.value);status.textContent='Pairing code copied. Paste it only on your own Android device.';}),h('p',{class:'hint',text:'On Android choose whether to include document text, then press Sync now. Saved work stays local when sharing stops. Reopen a conversation from History to see changes from your other device. Export important work as a backup.'})) as HTMLDetailsElement;
  linkPanelEl=linkPanel;
  const backups=backupTools({allowed:()=>!busy,collect:async all=>{await saveProject();const entries=all?await invoke<Entry[]>('workspace_list_projects',{query:''}):[{id:projectId}];if(entries.length>200)throw Error('Export up to 200 conversations per backup.');const projects:Project[]=[];let bytes=0;for(const entry of entries){const p=await invoke<Project>('workspace_load_project',{id:entry.id});p.sources=p.sources.map(source=>({...source,path:null}));bytes+=new TextEncoder().encode(JSON.stringify(p)).length;if(bytes>10_000_000)throw Error('Backup exceeds 10 MB. Export individual conversations.');projects.push(p);}return{kind:'coucou-windows-backup',version:1,projects};},export:async text=>{const path=await invoke<string>('workspace_export_pack',{text});status.textContent='Encrypted backup saved: '+path;return 'Saved: '+path;},restore:async value=>{await saveProject();const count=await invoke<number>('workspace_restore_pack',{text:JSON.stringify(value)});await refreshProjects();return count;}});
  const vault=vaultPanel({platform:'windows',allowed:()=>!busy,status:()=>invoke<VaultStatus>('workspace_vault_status'),enable:async()=>{let result:VaultStatus|undefined;await run(async()=>{await saveProject();result=await invoke<VaultStatus>('workspace_vault_enable');await refreshProjects();},'Encrypting saved conversations');if(!result)throw Error('Migration did not complete. See the workspace status.');return result;},key:()=>invoke<string>('workspace_vault_recovery_key'),recover:key=>invoke<void>('workspace_vault_recover',{key}),export:async text=>'Saved: '+await invoke<string>('workspace_export_pack',{text})});
  let snapshotOwner='';
  const versions=snapshotPanel({allowed:()=>!busy,list:async()=>{snapshotOwner=projectId;return{title:name.value,versions:await invoke<SavedVersion[]>('workspace_vault_versions',{id:snapshotOwner})};},restore:async seq=>{await invoke('workspace_vault_restore',{id:snapshotOwner,seq});await refreshProjects();}});

  const generalPanel=h('div',{class:'settings-panel-view'},
    h('div',{class:'settings-card'},
      h('h3',{text:'Appearance and reading'}),
      h('div',{class:'row'},appearance,textSize),
      h('label',{class:'check-row'},keepIsland,' Keep the island open while I use this workspace'),
      h('label',{class:'check-row'},showPreviews,' Show message previews in the history list'),
      h('h3',{text:'Desktop companion (Windows)'}),
      h('p',{class:'hint',text:'A small always-on-top helper with volume and media buttons. It never listens. It looks at your screen only when you press Screen, shows you the shot first, and sends it to your AI provider only after you press Send.'}),
      h('div',{class:'row'},button('Open companion',async()=>{await invoke('companion_open');status.textContent='Companion opened.';}),button('Close companion',async()=>{await invoke('companion_close');}))
    )
  );
  settingsPanels.set('general',generalPanel);

  const offlineModels=offlineModelsPanel();
  clearModelSnapshot=offlineModels.clearChecker;
  document.addEventListener('anf-view-changed',()=>{if(panel.hidden)offlineModels.clearChecker();});
  const aiPanel=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Conversations and AI'}),
      selector,
      button('Save project',async()=>{await saveProject();status.textContent='Conversation saved.';}),
      model,
      h('p',{class:'hint',text:'Answers come from the offline model files installed on this computer. Two local brains: Qwen3.5 4B always-on for routine work on machines up to 12 GB RAM, DeepSeek V4 Pro Qwen3.5 9B as escalation where the machine can carry it. Setup chooses for this machine and proves Ready with a self-test.' }),
      offlineModels.panel,
      offlineLibraryPanel(),
      h('details',{},
        h('summary',{text:'Conversation memory'}),
        memory,
        button('Summarize conversation into memory',async active=>{
          if(!history.length)throw Error('Start a conversation first.');
          const input=history.slice(-20).map(t=>`${t.role}: ${compact(t.content[0].text,700)}`).join('\n');
          const reply=await invoke<{text:string}>('workspace_ask',{job,query:'Summarize goals, preferences, decisions and unfinished tasks. Keep notes under 150 words. Do not invent facts.',sources:[{name:'Recent conversation',text:input,pages:[],path:null}],history:[],memory:memory.value,model:model.value});
          if(active!==operation)return;
          memory.value=reply.text.slice(0,12000);
          await saveProject();
          status.textContent='Memory updated. Review the notes above.';
        },'Summarizing conversation')
      )
    )
  );
  settingsPanels.set('ai',aiPanel);

  const mediaPanel=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Music, Streaming & Speech'}),
      subsonicPanel,
      h('details',{},
        h('summary',{text:'Neural read-aloud (experimental)'}),
        neuralReadAloudHint,
        h('label',{class:'check-row'},neuralReadAloud,' Use neural read-aloud in Reader')
      )
    )
  );
  settingsPanels.set('media',mediaPanel);

  const syncPanel=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Cross-Device Sync & Reading Position'}),
      koreaderPanel,
      linkPanel
    )
  );
  settingsPanels.set('sync',syncPanel);

  const cloudBackup=createCloudBackupPanel({
    notify:msg=>{status.textContent=msg;},
    listVaultFiles:async()=>{
      // Sizes come with the list now; this used to load up to 200 whole
      // projects over IPC just to measure each draft.
      const entries=await invoke<Entry[]>('workspace_list_projects',{query:''});
      return entries.slice(0,200).map(entry=>({
        path:`notes/${(entry.id===projectId?name.value:entry.name||entry.id).replace(/[\\/:*?"<>|]/g,'_')}.md`,
        size:entry.id===projectId?new TextEncoder().encode(draft.value).length:entry.draft_bytes??0,
        mtime:entry.id===projectId?Date.now():entry.updated||Date.now(),
      }));
    },
  });
  const vaultPanelEl=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Data, Privacy and Vault Recovery'}),
      vault,
      versions,
      backups,
      cloudBackup.root
    )
  );
  settingsPanels.set('vault',vaultPanelEl);

  const extPanel=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Appearance Themes'}),
      marketplacePanel()
    )
  );
  settingsPanels.set('extensions',extPanel);

  const openIntegrationsBtn=button('Open Integrations drawer',async()=>{openIntegrationsDrawer(url=>invoke('open_url',{url}));},'Opening Integrations');
  openIntegrationsBtn.classList.add('primary');
  const integrationsPanel=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Companion Apps & Integrations'}),
      h('p',{class:'hint',text:'Browse verified open-source companion applications (Kiwix, Audacity, Anki, and more) and built-in workspace tools.'}),
      openIntegrationsBtn
    )
  );
  settingsPanels.set('integrations',integrationsPanel);

  const sysPanel=h('div',{class:'settings-panel-view',hidden:true},
    h('div',{class:'settings-card'},
      h('h3',{text:'Files, Tools & System Diagnostics'}),
      h('details',{},
        h('summary',{text:'File and app actions'}),
        h('p',{class:'hint',text:'Preview each action before applying it. Organizing makes copies and preserves originals.'}),
        folder,folderName,button('Preview creating folder',()=>preview('folder')),
        openPath,button('Preview opening document',()=>preview('open')),
        button('Preview draft in Notepad',()=>preview('notepad')),
        actionFiles,button('Preview organization',()=>preview('organize')),
        actionDescription,apply
      ),
      h('details',{},
        h('summary',{text:'Optional websites'}),
        h('p',{class:'hint',text:'These open separate browser accounts. Website limits apply; answers stay in your browser.'}),
        h('div',{class:'row'},...Object.values(BROWSER_APPS).map(app=>button(app.label,async()=>{await invoke('open_url',{url:app.url});status.textContent=`Opened ${app.label} in your browser.`;})))
      ),
      updatesPanel(),
      h('details',{},
        h('summary',{text:'Installation details'}),
        button('Check installation',async()=>diagnostics()),
        diagnosticDetails
      )
    )
  );
  settingsPanels.set('system',sysPanel);

  const settingsNav=h('nav',{class:'settings-nav','aria-label':'Settings Categories'});
  const categories=[
    ['general','General'],
    ['ai','AI Models'],
    ['media','Audio & Media'],
    ['sync','Devices & Sync'],
    ['vault','Vault & Privacy'],
    ['extensions','Themes & Apps'],
    ['integrations','Integrations'],
    ['system','System & Health']
  ] as const;

  for(const [id,label] of categories){
    const btn=h('button',{type:'button',class:'settings-nav-btn',text:label,'aria-selected':id==='general'?'true':'false',onclick:()=>selectSettingsCategory(id)}) as HTMLButtonElement;
    settingsCatBtns.set(id,btn);
    settingsNav.append(btn);
  }

  const settingsHub=h('div',{class:'settings-hub'},settingsNav,h('div',{class:'settings-content'},...settingsPanels.values()));
  panel.append(settingsHub);
});
const studio=createStudio({list:()=>invoke<Entry[]>('workspace_list_projects',{query:''}),load:id=>invoke<Project>('workspace_load_project',{id}),current:()=>snapshot(),allowed:()=>!busy,view:showView,media:(q,options)=>musicHub.universalSearch(q,options),
 open:async id=>{await run(async()=>{await saveProject();const p=await invoke<Project>('workspace_load_project',{id});projectGeneration++;replyDraft.reset();projectId=p.id;projectRevision=p.revision;name.value=p.name;title.value=p.title;question.value=p.question;draft.value=p.draft;history=p.history;sources=p.sources;memory.value=p.memory;model.value=workingEngineProfile;lastSavedSignature=JSON.stringify(snapshot());renderSources();renderHistory();writing?.refresh(projectId);showView('writing');},'Opening note');},
 append:text=>{draft.value=appendDraft(draft.value,text);writing?.refresh(projectId);autosave();},commands:()=>{const open=(name:string)=>()=>document.dispatchEvent(new Event(name));return [
 {label:'Quick note',run:()=>quickNote.open()},
 {label:'Integrations · companion apps',run:()=>{openIntegrationsDrawer(url=>invoke('open_url',{url}));}},
 {label:'Devices · connect another device',run:()=>{showView('settings');selectSettingsCategory('sync');if(linkPanelEl)linkPanelEl.open=true;}},
 {label:'Keys · keyboard shortcuts',run:()=>void import('./shortcuts-dialog').then(m=>m.openShortcutsDialog())},
 {label:'AppFlowy board',run:open('anf-open-appflowy')},
 {label:'Cal.com schedule',run:open('anf-open-calcom')},
 {label:'Swarm review',run:open('anf-open-swarm')},
 {label:'Security challenge',run:open('anf-open-security')},
 {label:'Community support',run:open('anf-open-chatwoot')},
  ...anfCommands(jarvisActionContext).map((c)=>({label:c.label,run:c.run}))];},
 health:()=>linkNotice.textContent+'\n'+saved.textContent+'\nStored projects and backups are not encrypted at rest.\nModel readiness: run Check installation in Settings.'});root.append(studio.root);void restoreTheme();
const searchPill=h('button',{type:'button',class:'topbar-search','aria-label':'Search and commands (Ctrl+K)',onclick:()=>void studio.open()},h('span',{text:'Search…'}),h('kbd',{text:'Ctrl+K'}));
const quickNoteButton=h('button',{type:'button',class:'primary topbar-quick',text:'+ Quick note',onclick:()=>quickNote.open()});
viewTitle.classList.add('visually-hidden');
const navSection=(text:string)=>h('p',{class:'nav-section',text});
navigation.querySelector('[data-view=home]')?.before(navSection('Workspace'));
navigation.querySelector('[data-view=music]')?.before(navSection('Studio'));
navigation.querySelector('[data-view=settings]')?.before(navSection('System'));
const firstRunSetup=createFirstRunSetup({onReady:()=>{readyConfirmed=true;void diagnostics();}});
const talkSetup=createTalkSetup({checkBrain:async()=>{const d=await invoke<{runtime:boolean;model:boolean}>('workspace_diagnostics');return d.runtime&&d.model?{ok:true,detail:'Offline brain and runtime are present on this machine. No account or key needed.'}:{ok:false,detail:!d.model?'The offline brain is not downloaded yet — use the setup card above, then check again.':'The offline runtime is missing — open Settings \u2192 Check installation, then check again.'};},listProjects:async()=>(await invoke<Entry[]>('workspace_list_projects')).map(e=>e.name)});
// Talk setup lives on Home, not in the shell flow: an always-visible card
// above every view stole height from Music and pushed its native bounds
// over the activity bar (spotube-bounds gate). It prepends before the
// dashboard so it is not buried below it; a missing home panel fails
// loud instead of silently dropping the card.
const homePanel=panels.get('home');
if(!homePanel)throw new Error('Talk setup: home panel missing — card not placed');
homePanel.prepend(talkSetup.root);
const topbar=h('header',{class:'workspace-header anf-topbar'},viewTitle,h('div',{class:'project-title'},name,saved),h('div',{class:'topbar-center'},searchPill,anfPill),quickNoteButton);
main.replaceChildren(topbar,firstRunSetup.root,panelHost,h('footer',{class:'activity-bar'},h('div',{},status,progress,saveAlert.root,replyDraft.bar),cancel));
// Fast scroll down tucks the top bar away; scroll up, focus, a view
// switch, or the grab handle brings it back. See topbar-scroll.ts.
attachTopbarScrollHide({scroller:panelHost,header:topbar,host:main});
window.addEventListener('keydown',e=>{const event=e as KeyboardEvent;if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){const active=document.activeElement as HTMLElement|null;if(!active?.closest('input,textarea,select')&&!active?.isContentEditable){event.preventDefault();void studio.open();return;}}if(event.ctrlKey&&event.key==='Enter'){event.preventDefault();if(!busy)void run(ask,'Thinking locally');}if(event.ctrlKey&&event.key.toLowerCase()==='s'){event.preventDefault();if(!busy)void saveProject().catch(()=>{});}if(event.ctrlKey&&event.key.toLowerCase()==='f'){event.preventDefault();searchHistory.focus();}
  if((event.key==='?'&&!((event.target as HTMLElement)?.closest('input,textarea,select')||(event.target as HTMLElement)?.isContentEditable))||(event.ctrlKey&&event.key==='/')){
    event.preventDefault();
    void import('./shortcuts-dialog').then(m=>m.openShortcutsDialog());
  }});

foldGuidance(panelHost);showView('home');
void restoreTheme().then(()=>restoreFont()); // marketplace theme + font compose; font last
startDesktopUpdatePopup(root); // launch + close + 6-hourly check; silent offline, never blocks use
startStuckSignal(root); // on-device stuck counters; asks once, never sends anything
renderSources();setBusy(true);cancel.disabled=true;
const startupDuration = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - workspaceStartTime;
try {
  if (typeof performance !== 'undefined' && typeof performance.mark === 'function') {
    performance.mark('anf-workspace-startup');
  }
} catch {}
console.log(`[anf-perf] Workspace initial synchronous bootstrap: ${startupDuration.toFixed(2)}ms`);
(window as unknown as {__anfLazyRegistry?:typeof lazyRegistry;__anfStartupTime?:number}).__anfLazyRegistry = lazyRegistry;
(window as unknown as {__anfLazyRegistry?:typeof lazyRegistry;__anfStartupTime?:number}).__anfStartupTime = startupDuration;
async function diagnostics(){try{if(!linkAddress.value)linkAddress.value=await invoke<string>('link_address')||'';if(await invoke<boolean>('link_status'))linkNotice.textContent='Sharing is currently on. Stop sharing to revoke the existing code, or start again to display a new pairing code.';}catch{}const d=await invoke<{runtime:boolean;model:boolean;ocr:boolean;totalRam:number;freeRam:number;diskFree?:number;vulkan?:boolean;engine?:EngineResidency;documents:string;log:string;version:string}>('workspace_diagnostics');if(!folder.value)folder.value=d.documents;diagnosticDetails.textContent=`AnF ${d.version} · Runtime ${d.runtime?'ready':'missing'} · Model ${d.model?'ready':'not downloaded'} · OCR ${d.ocr?'ready':'missing'}${d.totalRam?` · ${(d.totalRam/1073741824).toFixed(1)} GB RAM`:''}${d.freeRam?` (${(d.freeRam/1073741824).toFixed(1)} GB free)`:''}${d.diskFree?` · ${(d.diskFree/1073741824).toFixed(1)} GB disk free`:''} · ${engineResidencyNote(d.engine,d.freeRam)}\nStartup log: ${d.log}`;status.textContent=!d.runtime?'Some offline files are missing. Open Settings → Check installation for details.':d.model?'Offline AI is installed. The setup card above confirms Ready with a self-test.':'Set up offline AI on Home: one download, sized for this machine, then a self-test.';workingEngineProfile=engineProfileId(chooseBrainProfileId(d.totalRam/1073741824));model.value=workingEngineProfile;await firstRunSetup.refresh({runtimeMissing:!d.runtime,totalRam:d.totalRam,freeRam:d.freeRam,diskFree:d.diskFree,vulkan:d.vulkan,ocr:d.ocr});if(readyConfirmed)status.textContent='Ready · Offline AI passed its self-test on this machine.';}
void (async()=>{try{await refreshProjects();await diagnostics();const entries=await invoke<Entry[]>('workspace_list_projects');if(entries.length){const p=await invoke<Project>('workspace_load_project',{id:entries[0].id});projectId=p.id;projectRevision=p.revision;name.value=p.name;title.value=p.title;question.value=p.question;draft.value=p.draft;history=p.history;sources=p.sources;memory.value=p.memory;model.value=workingEngineProfile;lastSavedSignature=JSON.stringify(snapshot());selector.value=p.id;renderHistory();renderSources();saved.textContent='Reopened your most recent project.';}else await saveProject();await invoke('log_line',{message:'workspace ready'});}catch(e){status.textContent=`Workspace initialization failed: ${String(e)}. Check installation and the startup log.`;}finally{setBusy(false);void dashboard.refresh();}})();

writing?.setNoteProvider(()=>invoke<Entry[]>('workspace_list_projects',{query:''}));
