import {h} from '../views/dom';
import {draftTasks,dayName} from './dashboard-data';
type Note={id:string;name:string;draft:string};
type Candidate={id:string;name:string;line:number;text:string};
type Adapter={current:()=>Note;list:()=>Promise<{id:string;name:string}[]>;load:(id:string)=>Promise<Note>;open:(id:string,line?:number)=>Promise<void>;allowed:()=>boolean};
function ordinal(name:string){
  const m=/^Daily · (\d{4})-(\d{2})-(\d{2})$/.exec(name);if(!m)return NaN;
  const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?+d/86400000:NaN;
}
export function recentCommitments(note:Note,now:Date):Candidate[]{
  const age=ordinal(dayName(now))-ordinal(note.name);
  // Explicit saved daily tasks only, never classified/ambiguous headers or comments.
  if(!(age>=1&&age<=7)||/^\s*---/.test(note.draft)||note.draft.includes('<!--'))return [];
  const lines=note.draft.split('\n');
  return draftTasks(note.draft).filter(t=>t.status==='todo'&&/^ {0,3}[-*] \[ \] /.test(lines[t.line])&&!/#habit\//i.test(t.text)&&!!t.text.trim()).map(t=>({id:note.id,name:note.name,line:t.line,text:t.text}));
}
const identity=(c:Candidate)=>JSON.stringify([c.id,c.name,c.line,c.text]);
export function createCommitmentPanel(a:Adapter,clock=()=>new Date()){
  const review=h('button',{type:'button',text:'Review a recent commitment'});
  const result=h('div',{class:'second-brain-answer',role:'status',hidden:true,style:'overflow-wrap:anywhere'});
  const root=h('div',{},h('p',{class:'hint',text:'Optional revisit of one unchecked task in a saved daily log from the past seven days. No deadline is inferred.'}),review,result);
  let epoch=0,shown:Candidate|null=null,day='';const snoozed=new Set<string>();
  const active=()=>a.allowed()&&root.isConnected&&!root.closest('[hidden],details:not([open])')&&document.visibilityState==='visible';
  function reset(){epoch++;shown=null;result.replaceChildren();result.hidden=true;review.disabled=false;}
  const snapshot=()=>{const n=a.current();return [n.id,n.name,n.draft];};
  function context(){const ticket=epoch,old=snapshot(),today=dayName(clock());return ()=>ticket===epoch&&active()&&today===dayName(clock())&&snapshot().every((v,i)=>v===old[i]);}
  function message(text:string){result.replaceChildren(h('p',{text}));result.hidden=false;}
  document.addEventListener('anf-view-changed',reset);document.addEventListener('anf-home-left',reset);window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  root.addEventListener('focusout',()=>{if(!active())reset();});
  // Closing the enclosing Tasks drawer invalidates any held lookup and visible row.
  let watched:Element|null=null; const watchDrawer=()=>{const drawer=root.closest('details');if(drawer&&drawer!==watched){watched=drawer;drawer.addEventListener('toggle',()=>{if(!drawer.open)reset();});}};
  review.addEventListener('click',()=>{
    if(!active())return;reset();watchDrawer();const now=clock(),today=dayName(now);
    if(day!==today){day=today;snoozed.clear();}const valid=context(),ticket=epoch,currentId=a.current().id;review.disabled=true;
    void (async()=>{try{
      const entries=(await a.list()).filter(e=>{const age=ordinal(today)-ordinal(e.name);return e.id!==currentId&&age>=1&&age<=7;}).sort((l,r)=>l.name.localeCompare(r.name)).slice(0,200);
      for(const e of entries){if(!valid())return;const n=await a.load(e.id);if(!valid())return;if(n.id!==e.id||n.name!==e.name)continue;
        const c=recentCommitments(n,now).find(row=>!snoozed.has(identity(row)));if(!c)continue;
        shown=c;result.hidden=false;result.append(h('p',{text:c.text}),h('p',{class:'hint',text:'Saved in '+c.name+' · no deadline inferred'}));
        const open=h('button',{type:'button',text:'Open source'}),later=h('button',{type:'button',text:'Not now'});result.append(h('div',{class:'row'},open,later));
        later.addEventListener('click',()=>{if(!valid()||shown!==c){reset();return;}snoozed.add(identity(c));reset();message('Set aside for today in this session.');});
        open.addEventListener('click',()=>{if(!valid()||shown!==c){reset();return;}open.disabled=true;later.disabled=true;void(async()=>{let canReport=()=>valid()&&shown===c;try{const fresh=await a.load(c.id);if(!valid()||shown!==c)return;if(!recentCommitments(fresh,clock()).some(row=>identity(row)===identity(c))){reset();message('That commitment changed. Review again.');return;}reset();canReport=context();await a.open(c.id,c.line);if(day===today&&dayName(clock())===today)snoozed.add(identity(c));}catch{if(canReport()){reset();message('Could not open saved source.');}}finally{if(shown===c){open.disabled=false;later.disabled=false;}}})();});return;
      }if(valid())message('No eligible unchecked commitment in the recent saved logs checked.');
    }catch{if(valid())message('Could not review saved commitments.');}finally{if(ticket===epoch)review.disabled=false;}})();
  });return root;
}
