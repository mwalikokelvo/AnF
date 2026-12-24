// Explicit, review-only linked-note updates. Nothing is written or inferred.
import {compileSecondBrain, inboxItemsForNote, hashText} from './second-brain';
import {outsideCodeLines} from './dashboard-data';
export type WikiNote = {id:string; name:string; draft:string};
export type WikiUpdate = { entity:string; field:string; value:string; source:string; sourceHash:string;
  status:'new-field'|'same'|'differs'|'unavailable'|'ambiguous'; existing:string[]; target?:string; targetHash?:string };
const fields = '(goal|status|decision)';
const entry = new RegExp('^\\s*\\[\\[([^\\[\\]| #]+(?: [^\\[\\]|#]+)*)\\]\\]\\s+'+fields+'\\s*:\\s*(.+?)\\s*$', 'i');
const existing = new RegExp('^\\s*'+fields+'\\s*:\\s*(.+?)\\s*$', 'i');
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
const key=(s:string)=>s.trim().toLowerCase();
export function previewLinkedUpdates(source:WikiNote, targets:readonly WikiNote[]):WikiUpdate[]{
  const item=eligible(source);
  if(!item)return [];
  const pages=targets.filter(n=>n.id!==source.id).flatMap(n=>{
    const t=eligible(n);if(!t)return [];
    const page=compileSecondBrain([t],{now:'preview'}).pages[0];
    return [{page,n}];
  });
  const result:WikiUpdate[]=[];
  for(const line of lines(item.text)){
    const m=entry.exec(line);if(!m)continue;
    const entity=m[1].trim(),field=key(m[2]),value=m[3].trim();
    if(!value||!entity)continue;
    const candidates=pages.filter(({page})=>key(page.title)===key(entity));
    const base={entity,field,value,source:item.name,sourceHash:hashText(item.text)};
    if(candidates.length!==1){result.push({...base,status:candidates.length?'ambiguous':'unavailable',existing:[]});continue;}
    const {page}=candidates[0];
    const values=[...new Set(lines(page.body).flatMap(line=>{const f=existing.exec(line);return f&&key(f[1])===field?[f[2].trim()]:[];}))];
    const status=!values.length?'new-field':values.every(v=>v===value)?'same':'differs';
    result.push({...base,status,existing:values,target:page.provenance[0].source,targetHash:page.provenance[0].hash});
  }
  return result;
}
