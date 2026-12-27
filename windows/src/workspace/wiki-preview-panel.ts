import {h} from '../views/dom';
import {previewLinkedUpdates,type WikiNote} from '../../../shared/domain/wiki-preview';
type Adapter={current:()=>WikiNote;list:()=>Promise<{id:string}[]>;load:(id:string)=>Promise<WikiNote>;allowed:()=>boolean};
export function createWikiPreviewPanel(a:Adapter){
  let generation=0;
  const output=h('div',{class:'second-brain-answer',role:'status',hidden:true,style:'overflow-wrap:anywhere'});
  const clear=h('button',{type:'button',text:'Clear preview',hidden:true});
  const start=h('button',{type:'button',text:'Preview linked updates'});
  const root=h('div',{},h('p',{class:'hint',text:'Computed from your linked local notes only — not connected to any wiki service, and no example notes are shown. In your current note, write a line like [[Project]] Status: Ready. Preview Goal, Status or Decision fields against linked notes. Nothing is changed.'}),h('div',{class:'row'},start,clear),output);
  const active=()=>a.allowed()&&root.isConnected&&!root.closest('[hidden]')&&document.visibilityState==='visible';
  function reset(){generation++;output.replaceChildren();output.hidden=true;clear.hidden=true;start.disabled=false;}
  clear.addEventListener('click',reset);
  document.addEventListener('anf-view-changed',reset);
  document.addEventListener('anf-home-left',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  window.addEventListener('blur',reset);
  start.addEventListener('click',()=>{
    if(!active())return;
    reset();
    const current=a.current(),source={id:current.id,name:current.name,draft:current.draft},ticket=generation;
    const valid=()=>{const n=a.current();return ticket===generation&&active()&&n.id===source.id&&n.name===source.name&&n.draft===source.draft;};
    start.disabled=true;
    void (async()=>{
      try{
        const targets:WikiNote[]=[];
        for(const {id} of await a.list()){if(!valid())return;if(id!==source.id)targets.push(await a.load(id));}
        if(!valid())return;
        const updates=previewLinkedUpdates(source,targets);
        output.hidden=false;clear.hidden=false;
        output.append(h('p',{class:'hint',text:'Read-only snapshot · exact field text, not a judgment about which claim is true. Preview again after changing notes.'}));
        if(!updates.length)output.append(h('p',{text:'No eligible explicit linked update lines in the current note.'}));
        const labels={same:'Matches',differs:'Review — differs', 'new-field':'New field — review',unavailable:'No eligible linked page',ambiguous:'Multiple matching note names — review'};
        for(const u of updates){
          output.append(h('div',{class:'second-brain-citation'},
            h('p',{text:u.entity+' · '+u.field+' · '+labels[u.status]}),
            h('p',{text:'Proposed: '+u.value}),
            h('p',{class:'hint',text:'Source: '+u.source+' · fingerprint '+u.sourceHash}),
            ...(u.target?[h('p',{class:'hint',text:'Linked source: '+u.target+' · fingerprint '+u.targetHash})]:[]),
            ...u.existing.map(v=>h('p',{text:'Existing: '+v}))));
        }
      }catch{if(valid()){output.hidden=false;clear.hidden=false;output.append(h('p',{text:'Preview unavailable. No notes were changed.'}));}}
      finally{if(ticket===generation)start.disabled=false;}
    })();
  });
  return root;
}
