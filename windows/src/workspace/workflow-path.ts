// Workflow Path — a workflow is a path through connected files.
// Original implementation of a simple discipline: name the workflow, not an
// "agent"; every arrow between files needs a verb (routes / reads / uses /
// writes / reviews); intake is gap-checked against required information and
// the owner reviews the gaps; each step is sorted into software / rules /
// AI / do-not-build; stable steps become scripts; a walk test proves a
// fresh reader can orient from the files alone. The model is the runtime
// for the instructions, never the router: the route, the file contracts and
// the checks live outside it, so variance has nowhere to hide.
// Everything is local: state persists in localStorage, export is a download.

import {h} from '../views/dom';

export type StepKind='software'|'rules'|'ai'|'dont-build';
export type ArrowVerb='routes'|'reads'|'uses'|'writes'|'reviews';
export interface WorkflowStep{
  id:string; title:string; file:string; input:string; output:string;
  check:string; kind:StepKind; gate:boolean; stableRuns:number;
}
export interface WorkflowArrow{from:string;to:string;verb:ArrowVerb}
export interface WorkflowPath{
  goal:string; steps:WorkflowStep[]; required:string[]; request:string;
  audit:string[]; ownerReviewed:boolean;
}

export const STEP_KINDS:Record<StepKind,string>={
  software:'Existing software does it',
  rules:'Fixed rules / script does it',
  ai:'AI interprets this step',
  'dont-build':'Do not build this',
};

let seq=0;
export function makeStep(partial:Partial<WorkflowStep>={}):WorkflowStep{
  seq+=1;
  return {id:'s'+seq+'-'+Math.random().toString(36).slice(2,7),title:'',file:'',input:'',output:'',
    check:'',kind:'ai',gate:false,stableRuns:0,...partial};
}

export function emptyWorkflow():WorkflowPath{
  return {goal:'',steps:[],required:[],request:'',audit:[],ownerReviewed:false};
}

/** The intake template shown in the source diagram, rebuilt as a starting path. */
export function intakeTemplate():WorkflowPath{
  return {
    goal:'Turn an incoming request into a reviewed, complete brief',
    required:['who is asking','what they want','deadline','budget or limits','what success looks like'],
    request:'',audit:[],ownerReviewed:false,
    steps:[
      makeStep({title:'Intake',file:'01_intake/CONTEXT.md',input:'request.md',output:'required-information.md',
        check:'Every required field is either filled or listed as a gap',kind:'rules'}),
      makeStep({title:'Gap check',file:'02_gap-check/SKILL.md',input:'required-information.md',output:'gaps.md',
        check:'gaps.md names each missing field once, nothing invented',kind:'ai'}),
      makeStep({title:'Owner review',file:'03_review/CONTEXT.md',input:'gaps.md',output:'brief.md',
        check:'Owner has answered or waived every gap',kind:'rules',gate:true}),
    ],
  };
}

export const TEMPLATES:Record<string,()=>WorkflowPath>={
  intake:intakeTemplate,
  research:()=>({goal:'Turn a question into a cited digest',required:['question','sources allowed','length','audience'],
    request:'',audit:[],ownerReviewed:false,steps:[
      makeStep({title:'Collect',file:'01_collect/CONTEXT.md',input:'question.md',output:'sources.md',check:'Every source has a link and date',kind:'software'}),
      makeStep({title:'Digest',file:'02_digest/SKILL.md',input:'sources.md',output:'digest.md',check:'Every claim cites a source line',kind:'ai'}),
      makeStep({title:'Review',file:'03_review/CONTEXT.md',input:'digest.md',output:'final.md',check:'Owner approves before sharing',kind:'rules',gate:true}),
    ]}),
  reading:()=>({goal:'Turn a book request into a listening plan',required:['book','voice choice','session length','deadline'],
    request:'',audit:[],ownerReviewed:false,steps:[
      makeStep({title:'Find',file:'01_find/CONTEXT.md',input:'request.md',output:'edition.md',check:'Edition is owned or licensed, named exactly',kind:'software'}),
      makeStep({title:'Plan',file:'02_plan/SKILL.md',input:'edition.md',output:'plan.md',check:'Sessions fit the deadline at the chosen length',kind:'ai'}),
      makeStep({title:'Confirm',file:'03_confirm/CONTEXT.md',input:'plan.md',output:'queue.md',check:'Owner confirms voice and start date',kind:'rules',gate:true}),
    ]}),
  practice:()=>({goal:'Turn a Spanish goal into daily practice',required:['level','minutes per day','topic','target date'],
    request:'',audit:[],ownerReviewed:false,steps:[
      makeStep({title:'Place',file:'01_place/CONTEXT.md',input:'goal.md',output:'level.md',check:'Placement uses real answers, not a guess',kind:'rules'}),
      makeStep({title:'Drill',file:'02_drill/SKILL.md',input:'level.md',output:'session.md',check:'Every drill answer is checkable',kind:'ai'}),
      makeStep({title:'Review',file:'03_review/CONTEXT.md',input:'session.md',output:'progress.md',check:'Owner sees errors before the next session',kind:'rules',gate:true}),
    ]}),
};

/** Detect the "agent" frame and restate the goal as a workflow. */
export function reframeGoal(goal:string):{agentFramed:boolean;restated:string;note:string}{
  const g=goal.trim();
  const agentFramed=/\b(agent|assistant|bot|persona|copilot|chatbot)\b/i.test(g);
  if(!g)return{agentFramed:false,restated:'',note:'Name the outcome first: what finished thing should exist?'};
  if(!agentFramed)return{agentFramed:false,restated:g,
    note:'Already framed as work, not a persona. Now give it steps with files.'};
  const stripped=g.replace(/\b(build|create|make|an?|the)\s+(ai\s+)?(agent|assistant|bot|persona|copilot|chatbot)\b/gi,'')
    .replace(/\s{2,}/g,' ').replace(/^[\s,.-]+|[\s,.-]+$/g,'').replace(/^(build|create|make)\s+(to\s+)?/i,'');
  const restated=stripped?('Automate the workflow: '+stripped.charAt(0).toLowerCase()+stripped.slice(1))
    :'Automate the workflow behind this goal';
  return{agentFramed:true,restated,
    note:'"Agent" is a naming convention. Remove it and the routing changes: steps, files and checks instead of steering a persona.'};
}

/** Arrows are derived, never drawn freehand: router routes, each step reads
 *  its input, uses its instruction file, writes its single output, and a
 *  gated step is reviewed by the owner. Every arrow therefore has a verb. */
export function deriveArrows(wf:WorkflowPath):WorkflowArrow[]{
  const arrows:WorkflowArrow[]=[];
  wf.steps.forEach((s,i)=>{
    arrows.push({from:'WORKFLOW.md',to:s.file||('step '+(i+1)),verb:'routes'});
    if(s.input.trim())arrows.push({from:s.file||('step '+(i+1)),to:s.input.trim(),verb:'reads'});
    arrows.push({from:s.file||('step '+(i+1)),to:'the work itself',verb:'uses'});
    if(s.output.trim())arrows.push({from:s.file||('step '+(i+1)),to:s.output.trim(),verb:'writes'});
    if(s.gate)arrows.push({from:'Owner',to:s.output.trim()||s.file||('step '+(i+1)),verb:'reviews'});
  });
  return arrows;
}

export interface PathIssue{level:'error'|'warn';message:string}
export function validatePath(wf:WorkflowPath):PathIssue[]{
  const issues:PathIssue[]=[];
  if(!wf.goal.trim())issues.push({level:'error',message:'No goal: name the finished thing this workflow produces.'});
  if(reframeGoal(wf.goal).agentFramed)issues.push({level:'warn',message:'Goal is agent-framed. Restate it as a workflow before adding steps.'});
  if(!wf.steps.length)issues.push({level:'error',message:'No steps yet. A workflow is a path: add the first step.'});
  const outputs=new Map<string,number>();
  wf.steps.forEach((s,i)=>{
    const label='Step '+(i+1)+(s.title?' ('+s.title+')':'');
    if(!s.title.trim())issues.push({level:'error',message:label+': no title.'});
    if(!s.file.trim())issues.push({level:'error',message:label+': no instruction file. The step must live in a file a fresh reader can open.'});
    if(!s.input.trim())issues.push({level:'error',message:label+': reads nothing. Name its input file.'});
    if(!s.output.trim())issues.push({level:'error',message:label+': writes nothing. Each step writes exactly one output file.'});
    if(/[,;]/.test(s.output))issues.push({level:'error',message:label+': more than one output named. Split it into two steps.'});
    if(!s.check.trim())issues.push({level:'error',message:label+': no exit check. The check must be able to fail without asking the model.'});
    if(s.kind==='dont-build')issues.push({level:'warn',message:label+': marked do-not-build. Delete it or say why it stays.'});
    if(s.kind==='ai'&&s.stableRuns>=3)issues.push({level:'warn',message:label+': ran the same way '+s.stableRuns+' times. Make it a script the model calls, not a prompt it re-derives.'});
    for(const out of s.output.split(/[,;]/).map(x=>x.trim().toLowerCase()).filter(Boolean))
      outputs.set(out,(outputs.get(out)||0)+1);
    if(s.input.trim()&&s.input.trim().toLowerCase()===s.output.trim().toLowerCase())
      issues.push({level:'error',message:label+': reads and writes the same file. A step never edits its own input.'});
    if(s.file.trim()&&wf.steps.some((o,j)=>j<i&&o.file.trim().toLowerCase()===s.file.trim().toLowerCase()))
      issues.push({level:'error',message:label+': instruction file "'+s.file.trim()+'" is already used by an earlier step. One contract per step.'});
    if(i>0){
      const prev=wf.steps[i-1].output.trim().toLowerCase();
      if(prev&&s.input.trim().toLowerCase()!==prev&&s.kind!=='dont-build')
        issues.push({level:'warn',message:label+': reads "'+s.input.trim()+'" but the previous step writes "'+wf.steps[i-1].output.trim()+'". The path has a break.'});
    }
  });
  wf.steps.forEach((s,i)=>{
    const out=s.output.trim().toLowerCase();
    if(out&&wf.steps.slice(0,i).some(o=>o.input.trim().toLowerCase()===out))
      issues.push({level:'error',message:'Step '+(i+1)+' writes "'+s.output.trim()+'", which an earlier step already read. The path loops back on itself.'});
  });
  for(const [out,count] of outputs)if(count>1)issues.push({level:'error',message:'"'+out+'" is written by '+count+' steps. One writer per file, or the path forks silently.'});
  const gates=wf.steps.filter(s=>s.gate).length;
  if(wf.steps.length>1&&gates===0)issues.push({level:'warn',message:'No owner review gate. Put one where the work becomes irreversible or needs judgement.'});
  if(wf.steps.length>1&&gates===wf.steps.length)issues.push({level:'warn',message:'Every step is gated. Reviewing everything becomes rubber-stamping; gate only judgement steps.'});
  return issues;
}

/** Intake gap-check: which required information is missing from the request?
 *  Deterministic keyword evidence, never invented answers. */
export function gapCheck(required:string[],request:string):{present:string[];gaps:string[]}{
  const text=' '+request.toLowerCase()+' ';
  const present:string[]=[],gaps:string[]=[];
  for(const field of required){
    const words=field.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2&&!['the','and','for','with','what','who'].includes(w));
    const hit=words.some(w=>text.includes(w))||/\d/.test(request)&&/deadline|date|budget|length|minutes|when/.test(field.toLowerCase());
    (hit?present:gaps).push(field);
  }
  return{present,gaps};
}

export type AuditBucket='spec'|'machine'|'language'|'programmer'|'history'|'agent-steering';
export function classifyAuditItem(item:string):AuditBucket{
  const t=item.toLowerCase();
  if(/agent|persona|prompt.*(steer|route)|orchestrat|handoff|memory layer/.test(t))return'agent-steering';
  if(/memory|ram|cpu|disk|bandwidth|machine|hardware|limit/.test(t))return'machine';
  if(/language|framework|library|api quirk|syntax|compiler/.test(t))return'language';
  if(/habit|preference|style|taste|how i|familiar/.test(t))return'programmer';
  if(/legacy|old|historical|because we always|inherited/.test(t))return'history';
  return'spec';
}
/** Weinberg's 20/80 as an audit, labelled an estimate — never a measurement. */
export function auditWork(items:string[]):{total:number;spec:number;specPct:number;buckets:Record<AuditBucket,number>;verdict:string}{
  const buckets:Record<AuditBucket,number>={spec:0,machine:0,language:0,programmer:0,history:0,'agent-steering':0};
  for(const item of items.filter(i=>i.trim()))buckets[classifyAuditItem(item)]+=1;
  const total=Object.values(buckets).reduce((a,b)=>a+b,0);
  const specPct=total?Math.round(100*buckets.spec/total):0;
  const verdict=!total?'List the pieces of work and the audit sorts them.'
    :specPct>=60?'Most of this work serves the problem itself. Keep the frame.'
    :specPct>=25?'A minority serves the problem. Ask what disappears if the frame changes — that part is psychological, not physical.'
    :'Almost none of this serves the problem directly. Reframe before building more: the removable part is the frame, not the machine.';
  return{total,spec:buckets.spec,specPct,buckets,verdict};
}

/** Walk test: can a fresh, memory-less reader orient from the files alone? */
export function walkTest(wf:WorkflowPath):{score:number;max:number;lines:string[]}{
  const lines:string[]=[];let score=0;const max=5;
  const checks:[boolean,string][]=[
    [!!wf.goal.trim(),'Router states the goal in one line'],
    [wf.steps.length>0&&wf.steps.every(s=>s.file.trim()),'Every step has an instruction file to open'],
    [wf.steps.length>0&&wf.steps.every(s=>s.input.trim()&&s.output.trim()),'Every step names what it reads and the one file it writes'],
    [wf.steps.length>0&&wf.steps.every(s=>s.check.trim()),'Every step ends in a check that can fail'],
    [wf.steps.some(s=>s.gate),'An owner review gate is marked'],
  ];
  for(const [ok,label] of checks){if(ok)score+=1;lines.push((ok?'PASS ':'FAIL ')+label);}
  return{score,max,lines};
}

/** The connected-files pack: router + one contract per step + gaps.
 *  One downloadable Markdown bundle with file separators. */
const clean=(t:string)=>t.replace(/^=====.*$/gm,'(separator removed)');
export function exportPack(wf:WorkflowPath):string{
  wf={...wf,goal:clean(wf.goal),request:clean(wf.request)};
  const {gaps}=gapCheck(wf.required,wf.request);
  const arrows=deriveArrows(wf);
  const parts:string[]=[];
  parts.push('===== WORKFLOW.md (router — read this first) =====\n\n# '+(wf.goal.trim()||'Untitled workflow')+
    '\n\nYou are the runtime for these instructions, not the router. Follow the route below in order. '+
    'Each step reads one file, uses its instruction file, and writes exactly one output file. '+
    'Do not skip a step, do not write files that are not named, and stop at owner review gates.\n\n## Route\n'+
    wf.steps.map((s,i)=>(i+1)+'. `'+(s.file||'step-'+(i+1)+'.md')+'` — '+s.title+' ('+STEP_KINDS[s.kind]+')').join('\n')+
    '\n\n## Arrows (every arrow has a verb)\n'+arrows.map(a=>'- `'+a.from+'` —'+a.verb+'→ `'+a.to+'`').join('\n')+
    '\n\n## Required information\n'+(wf.required.length?wf.required.map(r=>'- '+r).join('\n'):'- (none declared)'));
  wf.steps.forEach((s,i)=>{
    parts.push('===== '+(s.file||'step-'+(i+1)+'.md')+' =====\n\n# Step '+(i+1)+': '+s.title+
      '\n\n- Reads: `'+s.input+'`\n- Writes (only this): `'+s.output+'`\n- Done by: '+STEP_KINDS[s.kind]+
      '\n- Exit check (must be able to fail): '+s.check+
      (s.gate?'\n- Owner review gate: stop here and wait for the owner.':'')+
      (s.kind==='ai'&&s.stableRuns>=3?'\n- Note: stable for '+s.stableRuns+' runs — turn this into a script.':''));
  });
  parts.push('===== request.md =====\n\n'+(wf.request.trim()||'(paste the incoming request here)'));
  parts.push('===== gaps.md =====\n\n'+(gaps.length?gaps.map(g=>'- Missing: '+g).join('\n'):'No gaps: every required field is present.')+
    '\n\nOwner reviewed: '+(wf.ownerReviewed?'yes':'not yet'));
  const audit=auditWork(wf.audit);
  if(audit.total)parts.push('===== audit.md =====\n\nWork serving the problem itself: '+audit.spec+' of '+audit.total+
    ' ('+audit.specPct+'%). Estimate, not a measurement.\n\n'+audit.verdict);
  return parts.join('\n\n');
}

/** Convert a specialist-agent instruction box into workflow steps. */
export function personaToSteps(instruction:string):WorkflowStep[]{
  const sentences=instruction.split(/[.\n;]+/).map(s=>s.trim()).filter(s=>s.length>8).slice(0,6);
  return sentences.map((s,i)=>makeStep({
    title:s.charAt(0).toUpperCase()+s.slice(1,60),
    file:String(i+1).padStart(2,'0')+'_step/CONTEXT.md',
    input:i===0?'request.md':'step-'+i+'-output.md',
    output:'step-'+(i+1)+'-output.md',
    check:'Output does exactly this and nothing else: '+s.slice(0,80),
    kind:'ai',gate:i===sentences.length-1,
  }));
}

const STORE='anf-workflow-path-v1';
export function loadWorkflow(store:Pick<Storage,'getItem'>|undefined=typeof localStorage!=='undefined'?localStorage:undefined):WorkflowPath{
  try{const raw=store?.getItem(STORE);if(raw){const parsed=JSON.parse(raw);if(parsed&&Array.isArray(parsed.steps))return{...emptyWorkflow(),...parsed};}}catch{/* fresh start */}
  return intakeTemplate();
}
export function saveWorkflow(wf:WorkflowPath,store:Pick<Storage,'setItem'>|undefined=typeof localStorage!=='undefined'?localStorage:undefined){
  try{const raw=JSON.stringify(wf);if(raw.length<200000)store?.setItem(STORE,raw);}catch{/* storage unavailable: work still exports */}
}

export function createWorkflowPathPanel(notify:(text:string)=>void){
  let wf=loadWorkflow();
  const root=h('div',{class:'workflow-path'});
  const goal=h('input',{type:'text',placeholder:'Goal — the finished thing, e.g. Turn requests into reviewed briefs','aria-label':'Workflow goal'}) as HTMLInputElement;
  const reframeNote=h('p',{class:'hint',role:'status'});
  const stepsHost=h('div',{});
  const required=h('textarea',{rows:3,placeholder:'Required information, one per line','aria-label':'Required information'}) as HTMLTextAreaElement;
  const request=h('textarea',{rows:3,placeholder:'Paste an incoming request to gap-check it','aria-label':'Incoming request'}) as HTMLTextAreaElement;
  const gapsHost=h('div',{role:'status'});
  const auditInput=h('textarea',{rows:3,placeholder:'Pieces of work, one per line — the audit sorts problem work from frame work','aria-label':'Work audit items'}) as HTMLTextAreaElement;
  const auditHost=h('div',{role:'status'});
  const issuesHost=h('div',{role:'status'});
  const arrowsHost=h('div',{});
  const walkHost=h('div',{role:'status'});
  const persona=h('textarea',{rows:3,placeholder:'Paste a specialist-agent instruction and convert it to steps','aria-label':'Agent instruction to convert'}) as HTMLTextAreaElement;
  const reviewed=h('input',{type:'checkbox'}) as HTMLInputElement;

  function syncFromInputs(){
    wf.goal=goal.value;wf.required=required.value.split('\n').map(s=>s.trim()).filter(Boolean);
    wf.request=request.value;wf.audit=auditInput.value.split('\n').map(s=>s.trim()).filter(Boolean);
    wf.ownerReviewed=reviewed.checked;
  }
  function render(){
    goal.value=wf.goal;required.value=wf.required.join('\n');request.value=wf.request;
    auditInput.value=wf.audit.join('\n');reviewed.checked=wf.ownerReviewed;
    const r=reframeGoal(wf.goal);
    reframeNote.textContent=r.note+(r.agentFramed&&r.restated?' Restated: "'+r.restated+'"':'');
    stepsHost.replaceChildren(...wf.steps.map((s,i)=>{
      const title=h('input',{type:'text',value:s.title,placeholder:'Step title','aria-label':'Step '+(i+1)+' title'}) as HTMLInputElement;
      const file=h('input',{type:'text',value:s.file,placeholder:'01_intake/CONTEXT.md','aria-label':'Step '+(i+1)+' instruction file'}) as HTMLInputElement;
      const input=h('input',{type:'text',value:s.input,placeholder:'reads: request.md','aria-label':'Step '+(i+1)+' input file'}) as HTMLInputElement;
      const output=h('input',{type:'text',value:s.output,placeholder:'writes: gaps.md','aria-label':'Step '+(i+1)+' output file'}) as HTMLInputElement;
      const check=h('input',{type:'text',value:s.check,placeholder:'Exit check that can fail','aria-label':'Step '+(i+1)+' exit check'}) as HTMLInputElement;
      const kind=h('select',{'aria-label':'Step '+(i+1)+' done by'}) as HTMLSelectElement;
      for(const [value,label] of Object.entries(STEP_KINDS)){const o=h('option',{value,text:label}) as HTMLOptionElement;if(value===s.kind)o.selected=true;kind.append(o);}
      const gate=h('input',{type:'checkbox'}) as HTMLInputElement;gate.checked=s.gate;
      const bind=(el:HTMLInputElement|HTMLSelectElement,apply:(v:string)=>void)=>{
        el.addEventListener('input',()=>{apply(el.value);syncFromInputs();saveWorkflow(wf);renderOutputs();});
      };
      bind(title,v=>s.title=v);bind(file,v=>s.file=v);bind(input,v=>s.input=v);
      bind(output,v=>s.output=v);bind(check,v=>s.check=v);bind(kind,v=>s.kind=v as StepKind);
      gate.addEventListener('change',()=>{s.gate=gate.checked;syncFromInputs();saveWorkflow(wf);renderOutputs();});
      const runs=h('button',{type:'button',text:'Ran the same way ('+s.stableRuns+')',onclick:()=>{
        s.stableRuns+=1;syncFromInputs();saveWorkflow(wf);render();
        notify(s.stableRuns>=3?'Stable three times: this step wants to be a script, not a prompt.':'Run recorded. Three stable runs and it becomes a script candidate.');
      }});
      const remove=h('button',{type:'button',text:'Remove step',onclick:()=>{wf.steps.splice(i,1);syncFromInputs();saveWorkflow(wf);render();}});
      return h('fieldset',{},h('legend',{text:'Step '+(i+1)+(s.gate?' · owner review gate':'')}),
        title,file,input,output,check,kind,h('label',{},gate,' Owner review gate'),h('div',{class:'row'},runs,remove));
    }));
    renderOutputs();
  }
  function renderOutputs(){
    const issues=validatePath(wf);
    issuesHost.replaceChildren(h('h3',{text:'Path check'}),
      ...(issues.length?issues.map(x=>h('p',{class:'hint',text:(x.level==='error'?'✗ ':'⚠ ')+x.message}))
        :[h('p',{class:'hint',text:'✓ The path is whole: every step reads, writes one file, and can fail its check.'})]));
    arrowsHost.replaceChildren(h('h3',{text:'Connected files — every arrow has a verb'}),
      ...deriveArrows(wf).map(a=>h('p',{class:'hint',text:a.from+' —'+a.verb+'→ '+a.to})));
    const {present,gaps}=gapCheck(wf.required,wf.request);
    gapsHost.replaceChildren(h('h3',{text:'Intake gap-check'}),
      h('p',{class:'hint',text:wf.required.length
        ?('Present: '+(present.join(', ')||'none')+'. Gaps for owner review: '+(gaps.join(', ')||'none — ready.'))
        :'Declare the required information, then paste a request.'}));
    const audit=auditWork(wf.audit);
    auditHost.replaceChildren(h('h3',{text:'20/80 audit (estimate, not a measurement)'}),
      h('p',{class:'hint',text:audit.total
        ?(audit.spec+' of '+audit.total+' pieces serve the problem itself ('+audit.specPct+'%). '+audit.verdict)
        :audit.verdict}));
    const walk=walkTest(wf);
    walkHost.replaceChildren(h('h3',{text:'Walk test — fresh reader, files only: '+walk.score+'/'+walk.max}),
      ...walk.lines.map(l=>h('p',{class:'hint',text:l})));
  }
  for(const el of [goal,required,request,auditInput])
    el.addEventListener('input',()=>{syncFromInputs();saveWorkflow(wf);renderOutputs();
      const r=reframeGoal(wf.goal);reframeNote.textContent=r.note+(r.agentFramed&&r.restated?' Restated: "'+r.restated+'"':'');});
  reviewed.addEventListener('change',()=>{syncFromInputs();saveWorkflow(wf);});

  const templateRow=h('div',{class:'row'},...Object.entries(TEMPLATES).map(([name,make])=>
    h('button',{type:'button',text:'Template: '+name,onclick:()=>{wf=make();saveWorkflow(wf);render();notify('Template loaded: '+name+'. Edit it into your own path.');}})));
  root.append(
    h('h2',{text:'Workflow Path'}),
    h('p',{class:'hint',text:'A workflow is a path through connected files. Name the work, not an agent: the route, the file contracts and the checks live outside the model, and the model is only the runtime for the instructions. Everything stays on this computer.'}),
    templateRow,
    h('label',{text:'Goal'}),goal,reframeNote,
    h('button',{type:'button',text:'Use the restated goal',onclick:()=>{const r=reframeGoal(goal.value);if(r.restated){wf.goal=r.restated;saveWorkflow(wf);render();}}}),
    stepsHost,
    h('button',{type:'button',text:'Add step',onclick:()=>{syncFromInputs();wf.steps.push(makeStep());saveWorkflow(wf);render();}}),
    issuesHost,arrowsHost,
    h('h3',{text:'Intake'}),h('label',{text:'Required information'}),required,
    h('label',{text:'Incoming request'}),request,gapsHost,
    h('label',{},reviewed,' Owner reviewed the gaps'),
    h('h3',{text:'Frame audit'}),auditInput,auditHost,
    walkHost,
    h('h3',{text:'Convert an agent instruction'}),
    h('p',{class:'hint',text:'A specialist-agent prompt is a workflow wearing a persona. Paste it and each instruction becomes a step with a file, an output and a check.'}),
    persona,
    h('button',{type:'button',text:'Convert to steps',onclick:()=>{
      const steps=personaToSteps(persona.value);
      if(!steps.length){notify('Paste an instruction with at least one full sentence first.');return;}
      syncFromInputs();wf.steps=steps;saveWorkflow(wf);render();
      notify('Converted to '+steps.length+' steps. Name the files and checks before exporting.');
    }}),
    h('div',{class:'row'},
      h('button',{type:'button',text:'Download connected-files pack',onclick:()=>{
        syncFromInputs();
        const errors=validatePath(wf).filter(x=>x.level==='error');
        if(errors.length){notify('Fix the path first: '+errors[0].message);return;}
        const blob=new Blob([exportPack(wf)],{type:'text/markdown;charset=utf-8'});
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);
        a.download='workflow-path-pack.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        notify('Pack downloaded: router, step contracts, request, gaps and audit in one file. Split on the ===== lines into a folder.');
      }}),
      h('button',{type:'button',text:'Copy pack',onclick:async()=>{
        syncFromInputs();
        try{await navigator.clipboard.writeText(exportPack(wf));notify('Pack copied.');}
        catch{notify('Copy failed here — use Download instead.');}
      }}),
    ),
  );
  render();
  return{root};
}
