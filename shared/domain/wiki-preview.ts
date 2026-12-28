// Explicit, review-only linked-note updates. Nothing is written or inferred.
import {inboxItemsForNote, hashText} from './second-brain';
import {outsideCodeLines} from './dashboard-data';
export type WikiNote = {id:string; name:string; draft:string};
export type WikiUpdate = { entity:string; field:string; value:string; source:string; sourceHash:string;
  status:'new-field'|'same'|'differs'|'unavailable'|'ambiguous'; existing:string[]; target?:string; targetHash?:string };
// Split the first closing delimiter before matching fields. No overlapping
// repetitions can search an unfinished multi-word link on the UI thread.
function fieldValue(text:string){
  const m=/^(goal|status|decision)\s*:/i.exec(text.trimStart());
  if(!m)return null;
  const value=text.trimStart().slice(m[0].length).trim();
  return value?{field:m[1].toLowerCase(),value}:null;
}
function linkedEntry(line:string){
  const text=line.trimStart();
  if(!text.startsWith('[['))return null;
  const end=text.indexOf(']]',2);
  if(end<0)return null;
  const entity=text.slice(2,end).trim();
  if(!entity||/[\[\]|#]/.test(entity))return null;
  const rest=text.slice(end+2);
  if(!/^\s/.test(rest))return null;
  const field=fieldValue(rest);
  return field?{entity,...field}:null;
}
function eligible(note:WikiNote){
  // Fail closed on malformed/unknown explicit classification. The standard
  // inbox parser already applies the same approval boundary used by Ask.
  if(note.draft.trimStart().startsWith('---')){
    const header=/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(note.draft);
    if(!header)return null;
    const seen=new Set<string>();
    for(const line of header[1].split('\n')){
      if(line.trim()&&!/^[A-Za-z0-9_-]+:/.test(line))return null;
      const m=/^\s*(status|sensitivity|approved|private|visibility)\s*:\s*(.*?)\s*$/i.exec(line);
      if(!m)continue;
      const key=m[1].toLowerCase(),val=m[2].replace(/^"(.*)"$/,'$1').toLowerCase();
      if(seen.has(key))return null;
      seen.add(key);
      const valid:Record<string,string[]>={status:['draft','distilled','live','rejected'],sensitivity:['general','theology','identity','decision'],approved:['true','false'],private:['false'],visibility:['public','general']};
      if(!valid[key].includes(val))return null;
    }
    // Unknown-only headers cannot establish the preview classification.
    if(!seen.size)return null;
  }
  const item=inboxItemsForNote(note.name,note.draft)[0];
  if(item.status==='draft'||item.status==='rejected'||(item.sensitivity&&item.sensitivity!=='general'&&!item.approved))return null;
  return item;
}
function lines(text:string){
  // Only literal standalone lines; examples inside Markdown fenced code or
  // HTML comments are not instructions to change notes.
  let comment=false;
  return outsideCodeLines(text).map(v=>v.text).filter(line=>{
    if(comment||line.includes('<!--')){comment=!line.includes('-->');return false;}
    return !/^ {4}|^\t/.test(line);
  });
}
const key=(s:string)=>s.trim().toLocaleLowerCase();
export function previewLinkedUpdates(source:WikiNote, targets:readonly WikiNote[]):WikiUpdate[]{
  const item=eligible(source);
  if(!item)return [];
  // Vault links address real note names, not headings or compiled titles.
  // Fail closed on duplicate names before inspecting either note's body.
  const names=new Map<string,WikiNote[]>();
  for(const n of targets){
    if(n.id===source.id)continue;
    const name=key(n.name),matches=names.get(name);
    if(matches)matches.push(n);else names.set(name,[n]);
  }
  const result:WikiUpdate[]=[],sourceHash=hashText(item.text);
  for(const line of lines(item.text)){
    const entry=linkedEntry(line);if(!entry)continue;
    const {entity,field,value}=entry;
    const candidates=names.get(key(entity))??[];
    const base={entity,field,value,source:item.name,sourceHash};
    if(candidates.length!==1){result.push({...base,status:candidates.length?'ambiguous':'unavailable',existing:[]});continue;}
    const target=eligible(candidates[0]);
    if(!target){result.push({...base,status:'unavailable',existing:[]});continue;}
    const values=[...new Set(lines(target.text).flatMap(line=>{const f=fieldValue(line);return f?.field===field?[f.value]:[];}))];
    const status=!values.length?'new-field':values.every(v=>v===value)?'same':'differs';
    result.push({...base,status,existing:values,target:target.name,targetHash:hashText(target.text)});
  }
  return result;
}
