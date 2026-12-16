import {h} from '../views/dom';
import {references,knowledgeGraph,tagTree,templates,type KnowledgeNote,type TagBranch,type GraphNode} from './knowledge-data';
import {hasSearchOperators,searchVaultNotes} from './vault-search';
import {groupUniversalHits,sourceLabel,type UniversalHit} from './universal-search';
import {onlineLookupsEnabled} from './online-lookups';
import './studio.css';
export type StudioAdapter={list:()=>Promise<{id:string;name:string}[]>;load:(id:string)=>Promise<KnowledgeNote>;current:()=>KnowledgeNote;open:(id:string)=>Promise<void>;append:(text:string)=>void;view:(id:string)=>void;health:()=>string;allowed:()=>boolean;commands?:()=>{label:string;run:()=>void}[];media?:(query:string)=>Promise<UniversalHit[]>};
export function createStudio(a:StudioAdapter){
 const query=h('input',{type:'search','aria-label':'Search notes, documents, music, audiobooks, podcasts and radio',placeholder:'Search · BM25 · type:pdf · tag:#work · has:task · read:>50%'}),results=h('div',{class:'studio-results'}),status=h('p',{role:'status'}),title=h('h2',{text:'Search & commands'});
 let entries:KnowledgeNote[]=[],epoch=0,previous:HTMLElement|null=null,timer:ReturnType<typeof setTimeout>|undefined,mediaTimer:ReturnType<typeof setTimeout>|undefined,mediaHits:UniversalHit[]=[],mediaFor='';
 const close=()=>{epoch++;dialog.hidden=true;previous?.focus();};
 const action=(label:string,fn:()=>void)=>h('button',{type:'button',text:label,onclick:fn});
 const dialog=h('section',{class:'studio-dialog',role:'dialog','aria-modal':true,'aria-label':'Search and knowledge tools',hidden:true},h('header',{},title,action('Close search',close)),query,h('div',{class:'studio-actions'},action('Search',()=>paint()),action('Search online media',searchOnlineMedia),action('Backlinks',backlinks),action('Graph',graph),action('Tags',showTags),action('Insert wiki link',()=>{results.replaceChildren(...entries.slice(0,100).map(n=>action('[['+n.name+']]',()=>{if(!a.allowed())return;try{a.append('[['+n.name.replace(/[\[\]\n]/g,'')+']]');close();a.view('writing');}catch(e){status.textContent=String(e);}})));}),action('Templates',()=>{results.replaceChildren(...Object.entries(templates).map(([name,text])=>action(name,()=>{if(!a.allowed())return;try{a.append(text);close();a.view('writing');}catch(e){status.textContent=String(e);}})));}),action('Connection health',()=>{results.replaceChildren(h('pre',{text:a.health()}));})),status,results);
 async function open(){if(!a.allowed())return;previous=document.activeElement as HTMLElement;dialog.hidden=false;query.value='';entries=[];mediaHits=[];mediaFor='';results.replaceChildren();status.textContent='Loading saved notes…';query.focus();const request=++epoch;try{const list=await a.list(),current=a.current();let chars=0;for(const entry of list){if(request!==epoch)return;const note=entry.id===current.id?current:await a.load(entry.id);entries.push(note);chars+=note.draft.length+note.sources.reduce((n,s)=>n+s.text.length,0);if(entries.length>=1000||chars>8_000_000)break;}if(request!==epoch)return;status.textContent=`${entries.length} of ${list.length} notes indexed for BM25 search${entries.length<list.length?' · working set limit reached':''}.`;paint();}catch(e){if(request===epoch)status.textContent='Search could not load: '+String(e);}}
 function navigate(note:KnowledgeNote){if(!a.allowed())return;void a.open(note.id).then(close).catch(e=>status.textContent=String(e));}
 function rows(notes:KnowledgeNote[]){return notes.slice(0,100).map(n=>action(n.name,()=>navigate(n)));}
 function paint(){const q=query.value.trim();const found=searchVaultNotes(entries,q,200);const mode=!q?'commands':hasSearchOperators(q)?'filter':'BM25';if(q&&a.media&&mode==='BM25'){paintEverything(q,found);return;}results.replaceChildren(...(!q?['home','chat','documents','writing','music','audio','jarvis','settings'].map(view=>action('Go to '+(view==='jarvis'?'Kevo':view),()=>{close();a.view(view);})):[]),...(!q?(a.commands?.()||[]).map(c=>action(c.label,()=>{close();c.run();})):[]),...rows(found),h('p',{text:found.length>100?`${found.length} matches (${mode}); showing first 100. Refine your search.`:q?`${found.length} matching notes · ${mode}`:`${found.length} notes ready · pick a command or type to search`}));}
 // Universal search: notes plus the Music Hub's library, playlists, podcasts, radio and streaming sources, grouped by type, ad-free sources first.
 function searchOnlineMedia() {
  const q = query.value.trim();
  if (!q) { status.textContent = 'Type a search first.'; return; }
  if (!a.media) { status.textContent = 'Online media search is not available.'; return; }
  if (!onlineLookupsEnabled()) { status.textContent = 'Online lookups are off. Turn them on in the Music Hub to search online.'; return; }
  status.textContent = 'Searching online media…';
  const request = epoch;
  void a.media(q).then(hits => {
    if (request !== epoch || dialog.hidden || query.value.trim() !== q) return;
    mediaHits = hits;
    mediaFor = q;
    paint();
  }).catch(e => {
    if (request === epoch) status.textContent = 'Online search failed: ' + String(e);
  });
 }
 function paintEverything(q:string,found:KnowledgeNote[]){
  const media=a.media;
  // Media hits are filled only by the explicit Search online media action.
  // Typing never dispatches provider requests.
  const notes:UniversalHit[]=found.map(n=>({kind:'note',title:n.name,source:'local',id:n.id,play:()=>navigate(n)}));
  const groups=groupUniversalHits([...(mediaFor===q?mediaHits:[]),...notes]);
  results.replaceChildren(...groups.flatMap(g=>[h('h3',{text:g.label}),...g.hits.map(hit=>action(hit.kind==='note'?hit.title:hit.title+(hit.subtitle?' · '+hit.subtitle:'')+' · '+sourceLabel(hit.source),()=>playHit(hit)))]),h('p',{text:(mediaFor===q?'':'Searching songs, playlists, audiobooks, podcasts and radio… ')+(found.length>100?found.length+' matching notes; showing first 100.':found.length+' matching notes · BM25')}));
 }
 function playHit(hit:UniversalHit){if(hit.kind==='note'){hit.play();return;}status.textContent='Starting '+hit.title+'…';void Promise.resolve().then(hit.play).then(()=>{status.textContent='Sent to the Music Hub: '+hit.title+' ('+sourceLabel(hit.source)+')';}).catch(e=>{status.textContent='Could not play '+hit.title+': '+String(e);});}
 function backlinks(){const current=a.current(),name=current.name.toLocaleLowerCase(),linked=entries.filter(n=>n.id!==current.id&&references(n.draft).links.some(l=>l.toLocaleLowerCase()===name)),mentions=entries.filter(n=>n.id!==current.id&&!linked.some(l=>l.id===n.id)&&name.length>2&&n.draft.toLocaleLowerCase().includes(name));results.replaceChildren(h('h3',{text:'Links to '+current.name}),...rows(linked),h('h3',{text:'Unlinked mentions'}),...rows(mentions));}
 function showTags(){function branch(t:TagBranch):HTMLElement{const button=action('#'+t.tag+' · '+t.count,()=>{query.value='tag:#'+t.tag;paint();});return t.children.length?h('details',{class:'tag-branch'},h('summary',{text:t.tag.split('/').at(-1)+' · '+t.count}),button,...t.children.map(branch)):button;}const tree=tagTree(entries);results.replaceChildren(h('p',{text:'Tag folders include conversations with their child tags. The tree shows up to 2,000 tags, 12 levels deep.'}),...tree.map(branch));}
 function graph(){const {nodes,edges,omitted}=knowledgeGraph(entries.slice(0,70)),canvas=h('canvas',{width:900,height:550,'aria-label':'Notes, documents and tags relationship graph'});canvas.style.width='100%';canvas.style.height='auto';const ctx=canvas.getContext('2d');if(!ctx){status.textContent='Graph rendering is unavailable.';return;}
 const positions=nodes.map((n,i)=>({n,x:450+330*Math.cos(i/Math.max(1,nodes.length)*Math.PI*2),y:270+205*Math.sin(i/Math.max(1,nodes.length)*Math.PI*2)}));const byId=new Map(positions.map(p=>[p.n.id,p]));ctx.fillStyle='#121316';ctx.fillRect(0,0,900,550);ctx.strokeStyle='#665747';for(const edge of edges){const p=byId.get(edge.from)!,q=byId.get(edge.to)!;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();}for(const p of positions){ctx.fillStyle={note:'#c4a078',document:'#80adb6',tag:'#b99acf'}[p.n.kind];ctx.beginPath();ctx.arc(p.x,p.y,7,0,2*Math.PI);ctx.fill();ctx.fillStyle='#ededed';ctx.font='12px system-ui';ctx.fillText(p.n.label.slice(0,25),Math.min(720,p.x+10),p.y);}
 function select(n:GraphNode){if(n.kind==='tag'){query.value='tag:#'+n.tag;paint();return;}const note=entries.find(e=>e.id===n.noteId);if(!note||!a.allowed())return;if(n.kind==='document')void a.open(note.id).then(()=>{close();a.view('documents');}).catch(e=>status.textContent=String(e));else navigate(note);}
 canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*900/r.width,y=(e.clientY-r.top)*550/r.height;const hit=positions.find(p=>Math.hypot(p.x-x,p.y-y)<18);if(hit)select(hit.n);});results.replaceChildren(h('p',{text:`${nodes.length} nodes · ${edges.length} connections. Amber: notes; blue: documents; purple: tags. Document nodes open their conversation’s library. ${omitted||entries.length>70?'Graph limited to 70 conversations / 150 nodes; use search for the rest.':''}`}),canvas,...nodes.map(n=>action(n.kind+' · '+n.label,()=>select(n))));}

 query.addEventListener('input',()=>{clearTimeout(timer);if(mediaFor && query.value.trim() !== mediaFor){mediaHits=[];mediaFor='';}timer=setTimeout(paint,150);});
 dialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')close();if(e.key==='ArrowDown'||e.key==='ArrowUp'){const items=[query,...Array.from(results.querySelectorAll<HTMLElement>('button'))];const at=items.indexOf(document.activeElement as HTMLElement);if(at>=0||document.activeElement===query){e.preventDefault();items[Math.max(0,Math.min(items.length-1,at+(e.key==='ArrowDown'?1:-1)))]?.focus();}}if(e.key==='Tab'){const items=Array.from(dialog.querySelectorAll<HTMLElement>('button,input')).filter(e=>!e.hasAttribute('disabled'));if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus();}}});
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLocaleLowerCase()==='k'){e.preventDefault();void open();}});
 document.addEventListener('coucou-open-note',e=>{const name=(e as CustomEvent<string>).detail;if(typeof name!=='string')return;void open().then(()=>{query.value=name;paint();});});
  return{root:dialog,open,close};
}
