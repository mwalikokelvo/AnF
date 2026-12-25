// A single local cue, earned only by an explicit successful save boundary.
// No text, activity history, background monitoring or automatic action.
import {h} from '../views/dom';

export const BOUNDARY_SNOOZE_MS = 24 * 60 * 60 * 1000;
const KEY = 'anf-quick-capture-nudge-snooze';
interface StorageLike {getItem(key:string):string|null;setItem(key:string,value:string):void}

export function createBoundaryNudge(allowed:()=>boolean, storage:StorageLike|null, now=Date.now) {
  let generation=0, shown=false, mutedUntil=0;
  const dismiss=h('button',{type:'button',text:'Dismiss for 24 hours'});
  const root=h('div',{hidden:true,'aria-label':'Optional next step'},
    h('div',{class:'row'},h('span',{role:'status',class:'hint',text:'A good moment to review today’s log.'}),dismiss));
  function hide(){shown=false;root.hidden=true;}
  function invalidate(){generation++;hide();}
  dismiss.addEventListener('click',()=>{
    if(!shown||!allowed())return;
    mutedUntil=now()+BOUNDARY_SNOOZE_MS;
    try{storage?.setItem(KEY,String(mutedUntil));}catch{/* session still honors dismissal */}
    invalidate();
  });
  function suppressed(){
    const t=now();
    let stored=0;
    try{stored=Number(storage?.getItem(KEY)??0);}catch{}
    const validStored=Number.isFinite(stored)&&stored>t&&stored<=t+BOUNDARY_SNOOZE_MS;
    return mutedUntil>t||validStored;
  }
  return {
    root,
    begin(){invalidate();return generation;},
    invalidate,
    saved(ticket:number){
      if(ticket!==generation||!allowed()||suppressed())return false;
      // Consume this ticket so even a duplicate completion cannot reopen it.
      generation++;
      shown=true;root.hidden=false;
      return true;
    },
  };
}

type CaptureAdapter={
  scratch:HTMLTextAreaElement;
  state:HTMLElement;
  storage:StorageLike|null;
  allowed:()=>boolean;
  capture:(text:string)=>Promise<void>;
  list:()=>Promise<{id:string;name:string}[]>;
  open:(id:string)=>Promise<void>;
  notify:(text:string)=>void;
  dayName:()=>string;
  refresh:()=>void|Promise<void>;
};

export function createCaptureBoundary(a:CaptureAdapter):HTMLElement {
  const {scratch,state}=a;
  let saving=false;
  const active=()=>a.allowed()&&document.visibilityState==='visible'&&root.isConnected&&!root.closest('[hidden]');
  const nudge=createBoundaryNudge(active,a.storage);
  let viewObserver:MutationObserver|null=null;
  function invalidate(){viewObserver?.disconnect();viewObserver=null;nudge.invalidate();}
  function watchView(){
    // Android hides the shared Dashboard panel without emitting anf-view-changed.
    // Observe only this card's ancestors, starting at an explicit save boundary.
    viewObserver?.disconnect();
    if(typeof MutationObserver==='undefined')return;
    viewObserver=new MutationObserver(records=>{
      if(records.some(record=>record.oldValue===null)||!active())invalidate();
    });
    for(let ancestor=root.parentElement;ancestor;ancestor=ancestor.parentElement)
      viewObserver.observe(ancestor,{attributes:true,attributeFilter:['hidden'],attributeOldValue:true});
  }
  const capture=h('button',{type:'button',text:'Save to today’s log',onclick:()=>{
    if(saving||!active())return;
    saving=true;capture.disabled=true;
    const value=scratch.value,ticket=nudge.begin();
    watchView();
    void a.capture(value).then(()=>{
      if(scratch.value===value){
        scratch.value='';
        try{localStorage.removeItem('coucou-quick-capture');}catch{}
        if(value.trim())nudge.saved(ticket);
      }
      state.textContent='Saved in '+a.dayName()+'.';
      void a.refresh();
    }).catch(e=>state.textContent=String(e).replace(/^Error: /,'')).finally(()=>{saving=false;capture.disabled=false;});
  }});
  try{scratch.value=localStorage.getItem('coucou-quick-capture')||'';}catch{}
  scratch.addEventListener('input',()=>{
    invalidate();
    try{localStorage.setItem('coucou-quick-capture',scratch.value);}catch{state.textContent='Scratchpad cannot be saved automatically here; use Save to today’s log.';}
  });
  const open=h('button',{type:'button',text:'Open today’s log',onclick:()=>{
    if(!active())return;
    invalidate();
    const day=a.dayName();
    void a.list().then(entries=>{
      if(!active()||day!==a.dayName())return;
      const today=entries.find(e=>e.name===day);
      if(today)return a.open(today.id);
      state.textContent='Save your first thought to create today’s log.';
    }).catch(e=>a.notify(String(e)));
  }});
  const root:HTMLElement=h('article',{class:'capture-card'},h('h3',{text:'Quick capture'}),scratch,h('div',{class:'row'},capture,open),state,nudge.root);
  // Losing visibility is a boundary invalidation, not a source of new activity.
  document.addEventListener('anf-view-changed',()=>{if(!active())invalidate();});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')invalidate();});
  window.addEventListener('blur',invalidate);
  return root;
}
