/** Manual recall cards from explicit, local AnF transcript notes; no AI or storage. */
export const MAX_TRANSCRIPT_BYTES = 1024 * 1024;
export type LectureSegment = { start: string; end: string; text: string };
const stamp = '(\\d{2,}:[0-5]\\d)';
const marker = new RegExp('^> \\*\\*\\[' + stamp + ' - ' + stamp + '\\]\\*\\* (.+)$');
function seconds(t: string) { const [m,s] = t.split(':').map(Number); return m*60+s; }
export function parseLectureTranscript(text: string): LectureSegment[] {
  if (!text || text.length > MAX_TRANSCRIPT_BYTES) throw Error('Invalid transcript');
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  if (lines[0] !== '---') throw Error('Not an AnF transcript');
  const boundary = lines.indexOf('---', 1);
  if (boundary < 0 || !lines.slice(1,boundary).includes('type: voice-memo')) throw Error('Not an AnF transcript');
  const heading = lines.findIndex((line,i) => i > boundary && line.trim() !== '');
  if (heading < 0 || !lines[heading].startsWith('# ')) throw Error('Not an AnF transcript');
  const out: LectureSegment[] = [];
  let continued=false;
  for (const line of lines.slice(heading+1)) {
    if (!line.trim()) {continued=false;continue;}
    const m = marker.exec(line);
    if(!m && continued && out.length && !line.startsWith('>')) {
      const last=out[out.length-1];
      if(last.text.length+line.length+1>4000)throw Error('Oversized segment');
      last.text+='\n'+line.trim();continue;
    }
    if (!m || !m[3].trim() || m[3].length > 4000 || out.length >= 2000 ||
      !Number.isSafeInteger(seconds(m[1])) || !Number.isSafeInteger(seconds(m[2])) ||
      seconds(m[2]) < seconds(m[1]) || (out.length>0 && seconds(m[1])<seconds(out[out.length-1].start))) throw Error('Invalid timestamp segment');
    out.push({start:m[1],end:m[2],text:m[3].trim()});continued=true;
  }
  if (!out.length) throw Error('No timestamped segments');
  return out;
}
const singleLine = (s:string) => s.replace(/[\t\r\n\u0000-\u001f\u007f]+/g,' ').trim();
export function lectureCitation(file:string, segment:LectureSegment) {
  return singleLine(file).slice(0,255) + ' · ' + segment.start + '–' + segment.end + ' (relative to transcript)';
}
export function lectureAnkiText(question:string, answer:string, citation:string) {
  if (!singleLine(question) || !singleLine(answer) || !citation.trim()) throw Error('Card incomplete');
  const quote = (s:string) => '"' + singleLine(s).replace(/"/g,'""') + '"';
  return '#separator:Tab\n#html:false\n' + quote(question) + '\t' + quote(answer + ' · Source: ' + citation) + '\n';
}
export function createLectureCardsPanel(exportText?:(name:string,text:string,mime:string)=>void) {
  const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=> {
    const node=document.createElement(tag); if(text!==undefined)node.textContent=text; return node;
  };
  const root=el('details');root.className='audio-card lecture-cards';
  const summary=el('summary','Study a timestamped transcript');
  const body=el('div');body.className='lecture-cards-body';
  const input=el('input');input.type='file';input.accept='.md,text/markdown,text/plain';input.setAttribute('aria-label','Local AnF transcript');
  const label=el('label','Choose an existing AnF transcript (.md)');label.append(input);
  const status=el('p');status.setAttribute('role','status');
  const select=el('select');select.setAttribute('aria-label','Timestamped segment');
  const selectLabel=el('label','Choose a segment');selectLabel.append(select);
  const excerpt=el('p');excerpt.className='lecture-cards-excerpt';
  const source=el('p');source.className='lecture-cards-source';
  const question=el('textarea');question.maxLength=500;question.rows=2;question.setAttribute('aria-label','Your question');
  const answer=el('textarea');answer.maxLength=1000;answer.rows=3;answer.setAttribute('aria-label','Your answer');
  const qlabel=el('label','Your question');qlabel.append(question);
  const alabel=el('label','Your answer');alabel.append(answer);
  const preview=el('div');preview.className='lecture-cards-preview';
  const front=el('p'),back=el('p');preview.append(el('strong','Front'),front,el('strong','Back'),back);
  const download=el('button','Download Anki text');download.type='button';
  const card=el('div');card.className='lecture-cards-body';
  card.append(selectLabel,excerpt,source,qlabel,alabel,preview,download);
  body.append(el('p','Use only transcripts you have permission to study. Write your own recall question and answer. Changing segments clears the unsaved card. Nothing is generated or saved automatically.'),label,status,card);
  root.append(summary,body);
  let generation=0, segments:LectureSegment[]=[], filename='';
  const active=()=>root.open&&root.isConnected&&!document.hidden&&!root.closest('[hidden]');
  const render=()=>{
    const selected=segments[Number(select.value)];
    card.hidden=!selected;
    excerpt.textContent=selected?.text||'';source.textContent=selected?lectureCitation(filename,selected):'';
    front.textContent=question.value;back.textContent=answer.value+(selected?' · Source: '+source.textContent:'');
    download.disabled=!selected||!singleLine(question.value)||!singleLine(answer.value);
  };
  function reset(close=true) {
    generation++;segments=[];filename='';input.value='';select.replaceChildren();
    question.value='';answer.value='';status.textContent='';render();
    if(close)root.open=false;
  }
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];reset(false);
    if(!file||!active())return;
    const token=generation;
    if(!/\.md$/i.test(file.name)||file.size>MAX_TRANSCRIPT_BYTES){status.textContent='Choose a Markdown transcript up to 1 MB.';return;}
    status.textContent='Reading local transcript…';
    try {
      const text=await file.text();
      if(token!==generation||!active())return;
      const parsed=parseLectureTranscript(text);
      segments=parsed;filename=file.name;
      select.replaceChildren(...parsed.map((seg,i)=>{const opt=el('option',seg.start+'–'+seg.end);opt.value=String(i);return opt;}));
      status.textContent=parsed.length+' timestamped segments loaded from '+singleLine(filename).slice(0,255)+'.';render();
    } catch { if(token===generation&&active())status.textContent='Could not load a timestamped AnF transcript. Use a note with ordered timestamped segments (no ambiguous blank lines within a segment).'; }
  });
  select.addEventListener('change',()=>{question.value='';answer.value='';render();});
  question.addEventListener('input',render);answer.addEventListener('input',render);
  download.addEventListener('click',()=>{
    if(!active()||download.disabled)return;
    const seg=segments[Number(select.value)];if(!seg)return;
    const text=lectureAnkiText(question.value,answer.value,lectureCitation(filename,seg));
    try {
      if(exportText) {
        exportText('transcript-study-card.txt',text,'text/plain');
      } else {
        const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
        try {
          const a=el('a');a.href=url;a.download='transcript-study-card.txt';a.click();
        } finally {
          setTimeout(()=>URL.revokeObjectURL(url),30000);
        }
      }
      status.textContent=exportText?'Export requested. In Anki, import as plain text (Tab, Basic).':'Download requested. In Anki, import as plain text (Tab, Basic).';
    } catch {
      status.textContent='Could not request the export. Try again.';
    }
  });
  if(typeof MutationObserver==='function'){
    new MutationObserver(records=>{if(!root.open||records.some(r=>r.oldValue!==null))reset(false);}).observe(root,{attributes:true,attributeFilter:['open'],attributeOldValue:true});
  }else{
    // Older DOM implementations still clear on toggles and before a user closes.
    summary.addEventListener('click',()=>{if(root.open)reset(false);});
    root.addEventListener('toggle',()=>reset(false));
  }
  document.addEventListener('anf-view-changed',()=>reset());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  window.addEventListener('pagehide',()=>reset());
  render();
  return {root,reset};
}
