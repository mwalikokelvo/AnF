import {searchDocument,DocumentSearchNavigator} from './search-in-document';
import {nextReaderNavMode,readerNavModeAfterFocus,readerNavToggleShortcut,readerNavZone,type ReaderNavMode} from './reader-nav';
import {createSpeechPlayer} from './speech-player';
import {h} from '../views/dom';
import {sections,readingState,addHighlight,type ReadingSource,type ReadingSection,type Highlight} from './reader-data';
import {addToReadingQueue,loadReadingQueue} from './article-publishing';
import {parseBionicSpans} from './bionic-reading';
import {createOcrStatusIndicator} from './ocr-client';
import {koreaderOnReaderClose,koreaderOnReaderOpen,loadKoreaderSettings,scheduleKoreaderPush} from './koreader-bridge';
import {debounce} from './virtual-list';
import './reader.css';

export function createReader(changed:()=>void,clip:(text:string,source:string)=>void,notify:(s:string)=>void,ask?:(text:string,source:string)=>void){
  const audio=createSpeechPlayer();
  let scrollKey='',scrollTimer:ReturnType<typeof setTimeout>|undefined,listenTimer:ReturnType<typeof setInterval>|undefined;
  const stopListening=()=>{if(listenTimer)clearInterval(listenTimer);listenTimer=undefined;audio.stop();audio.root.hidden=true;};
  let source:ReadingSource|undefined,parts:ReadingSection[]=[],index=0,selection:{start:number;end:number}|undefined,previousFocus:HTMLElement|null=null;
  const title=h('h2'),progress=h('p',{class:'reader-progress',role:'status'}),meter=h('div',{class:'reader-meter','aria-hidden':'true'},h('span')),notice=h('p',{role:'status',class:'reader-notice'});
  const page=h('pre',{class:'reader-page',tabindex:0,'aria-label':'Document text — select an excerpt to highlight'}),notes=h('div',{class:'reader-notes'});
  const toc=h('select',{'aria-label':'Reading section'}),bookmarks=h('select',{'aria-label':'Saved bookmarks'});
  const note=h('textarea',{'aria-label':'Note about the selected excerpt',maxlength:1000,placeholder:'Optional note for the selected excerpt'});
  const color=h('select',{'aria-label':'Highlight color'},...['gold','green','pink'].map(value=>h('option',{value,text:value})));
  const select=(label:string,items:[string,string][])=>h('select',{'aria-label':label},...items.map(([value,text])=>h('option',{value,text})));
  const theme=select('Reading theme',[['dark','Soft dark'],['black','AMOLED black'],['sepia','Warm sepia'],['light','Light'],['amber','Night amber']]);
  const font=select('Reading font',[['serif','Serif'],['sans','Sans serif'],['mono','Monospace']]);
  const size=select('Reading font size',[['18','18 px'],['20','20 px'],['24','24 px'],['28','28 px']]);
  const line=select('Reading line spacing',[['1.5','Compact'],['1.8','Comfortable'],['2.1','Spacious']]);
  const width=select('Reading width',[['640','Narrow'],['860','Wide']]);
  const action=(label:string,fn:()=>void)=>{const b=h('button',{text:label,type:'button'});b.addEventListener('click',()=>{try{fn();}catch(e){notice.textContent=String(e).replace(/^Error: /,'');}});return b;};
  let bionicActive=false;
  try{bionicActive=localStorage.getItem('anf-reader-bionic')==='1';}catch{}
  const bionicBtn=action(bionicActive?'Bionic: On':'Bionic: Off',()=>{
    bionicActive=!bionicActive;
    bionicBtn.textContent=bionicActive?'Bionic: On':'Bionic: Off';
    try{localStorage.setItem('anf-reader-bionic',bionicActive?'1':'0');}catch{}
    render();
  });
  let zenMode=false;
  try{zenMode=localStorage.getItem('anf-reader-zen')==='1';}catch{}
  const zenBtn=action(zenMode?'Exit Zen':'Zen',()=>{
    zenMode=!zenMode;
    root.classList.toggle('reader-zen',zenMode);
    zenBtn.textContent=zenMode?'Exit Zen':'Zen';
    try{localStorage.setItem('anf-reader-zen',zenMode?'1':'0');}catch{}
    notice.textContent=zenMode?'Zen mode: distractions hidden. Press Zen to restore.':'Standard reader view restored.';
  });

  const searchNav=new DocumentSearchNavigator();
  const searchInput=h('input',{class:'reader-search-input',type:'search',placeholder:'Find in document…','aria-label':'Find in document'}) as HTMLInputElement;
  const searchStatus=h('span',{class:'reader-search-status',text:''});
  function stepMatch(dir:number){
    if(!source)return;
    const match=dir>0?searchNav.next():searchNav.prev();
    searchStatus.textContent=searchNav.statusText();
    if(match){
      if(match.sectionIndex!==index)go(match.sectionIndex);
      notice.textContent=`Match in ${match.sectionLabel}: ${match.snippet}`;
    }
  }
  let searchedFor='';
  function executeSearch(){
    if(!source)return;
    searchedFor=searchInput.value;
    const res=searchDocument(source.text,searchInput.value,parts);
    searchNav.setResult(res);
    searchStatus.textContent=searchNav.statusText();
    const match=searchNav.current();
    if(match){
      if(match.sectionIndex!==index)go(match.sectionIndex);
      notice.textContent=`Match in ${match.sectionLabel}: ${match.snippet}`;
    }
  }
  function closeSearch(){searchBar.hidden=true;page.focus();}
  function toggleSearch(){
    searchBar.hidden=!searchBar.hidden;
    if(!searchBar.hidden){searchInput.focus();if(searchInput.value)executeSearch();}
  }
  // A source can be 2,000,000 characters; scanning it per keystroke is the lag.
  searchInput.addEventListener('input',debounce(executeSearch,150));
  searchInput.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();if(searchInput.value!==searchedFor)executeSearch();else stepMatch(e.shiftKey?-1:1);}
    else if(e.key==='Escape'){e.preventDefault();closeSearch();}
  });
  const searchBar=h('div',{class:'reader-search-bar',hidden:true},
    searchInput,
    h('button',{type:'button','aria-label':'Previous match',text:'▲',onclick:()=>stepMatch(-1)}),
    h('button',{type:'button','aria-label':'Next match',text:'▼',onclick:()=>stepMatch(1)}),
    searchStatus,
    h('button',{type:'button','aria-label':'Close search',text:'✕',onclick:()=>closeSearch()})
  );
  const findBtn=action('Find',toggleSearch);

  function appendText(parent:HTMLElement,txt:string){
    if(bionicActive){
      const spans=parseBionicSpans(txt);
      for(const s of spans){
        if(s.bold)parent.append(h('b',{text:s.text}));
        else parent.append(document.createTextNode(s.text));
      }
    }else{
      parent.append(document.createTextNode(txt));
    }
  }
  const close=()=>{if(source){const state=readingState(source.reading,source.text);state.offset=parts[index].start;source.reading=state;const settings=loadKoreaderSettings(),text=source.text,st=readingState(source.reading,source.text);changed();void koreaderOnReaderClose(settings,text,st,msg=>{notice.textContent=msg;});}saveScroll();stopListening();root.hidden=true;selection=undefined;source=undefined;previousFocus?.focus();};
  const exit=action('Close reader',close);
  const prev=action('Previous section',()=>go(index-1)),next=action('Next section',()=>go(index+1));
  const ocrFileInput=h('input',{type:'file',accept:'image/*,.pdf',style:'display:none'}) as HTMLInputElement;
  const ocrStatus=createOcrStatusIndicator({notify:(msg)=>{notice.textContent=msg;}});
  ocrFileInput.addEventListener('change',async()=>{
    const file=ocrFileInput.files?.[0];if(!file)return;
    notice.textContent='Parsing with Unlimited-OCR…';
    try{
      const {parseImageBlobWithOcr}=await import('./ocr-client');
      const res=await parseImageBlobWithOcr(file);
      if(source){
        source.text=res.markdown;
        parts=sections(source.text);
        index=0;
        toc.replaceChildren(...parts.map((p,i)=>h('option',{value:i,text:p.label})));
        render();
        changed();
        notice.textContent=`Parsed with Unlimited-OCR (${res.headings.length} sections, ${res.tablesCount} tables).`;
      }
    }catch(e){
      notice.textContent='OCR error: '+String(e);
    }finally{ocrFileInput.value='';}
  });
  function showReadingStats(){
    if(!source)return;
    const current=parts[index];
    const state=readingState(source.reading,source.text);
    const totalWords=source.text.trim().split(/\s+/u).length;
    const remainingWords=source.text.slice(current.start).trim().split(/\s+/u).length;
    const readWords=Math.max(0, totalWords - remainingWords);
    const pct=Math.round((current.end / Math.max(1, source.text.length)) * 100);
    const estMinutes=Math.max(1, Math.ceil(remainingWords / 220));
    const dialog=h('dialog',{class:'music-dialog reader-stats-dialog','aria-label':'Reading Statistics'});
    const closeBtn=h('button',{text:'Close',type:'button',onclick:()=>{dialog.close();dialog.remove();}});

    dialog.append(
      h('div',{class:'reader-stats-header'},
        h('h3',{text:`Reading Stats · ${source.name}`}),
        h('p',{class:'hint',text:`Section ${index+1} of ${parts.length} · ${pct}% completed`})
      ),
      h('div',{style:'display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:16px 0'},
        h('div',{class:'stat-card',style:'padding:14px;background:var(--surface,#1f2933);border-radius:12px;border:1px solid var(--line,#385052)'},
          h('span',{style:'font-size:11px;color:var(--muted,#8fa0a3);text-transform:uppercase;letter-spacing:0.05em',text:'Progress'}),
          h('h2',{style:'margin:6px 0 0;font-size:26px;color:var(--accent,#79e4b4)',text:`${pct}%`}),
          h('span',{style:'font-size:12px;color:var(--muted,#8fa0a3)',text:`${readWords.toLocaleString()} / ${totalWords.toLocaleString()} words`})
        ),
        h('div',{class:'stat-card',style:'padding:14px;background:var(--surface,#1f2933);border-radius:12px;border:1px solid var(--line,#385052)'},
          h('span',{style:'font-size:11px;color:var(--muted,#8fa0a3);text-transform:uppercase;letter-spacing:0.05em',text:'Time Remaining'}),
          h('h2',{style:'margin:6px 0 0;font-size:26px;color:var(--ink,#edf4ef)',text:`~${estMinutes}m`}),
          h('span',{style:'font-size:12px;color:var(--muted,#8fa0a3)',text:'At 220 words / min'})
        ),
        h('div',{class:'stat-card',style:'padding:14px;background:var(--surface,#1f2933);border-radius:12px;border:1px solid var(--line,#385052)'},
          h('span',{style:'font-size:11px;color:var(--muted,#8fa0a3);text-transform:uppercase;letter-spacing:0.05em',text:'Highlights & Notes'}),
          h('h2',{style:'margin:6px 0 0;font-size:26px;color:var(--ink,#edf4ef)',text:String(state.annotations.length)}),
          h('span',{style:'font-size:12px;color:var(--muted,#8fa0a3)',text:'Saved in document'})
        ),
        h('div',{class:'stat-card',style:'padding:14px;background:var(--surface,#1f2933);border-radius:12px;border:1px solid var(--line,#385052)'},
          h('span',{style:'font-size:11px;color:var(--muted,#8fa0a3);text-transform:uppercase;letter-spacing:0.05em',text:'Bookmarks'}),
          h('h2',{style:'margin:6px 0 0;font-size:26px;color:var(--ink,#edf4ef)',text:String(state.bookmarks.length)}),
          h('span',{style:'font-size:12px;color:var(--muted,#8fa0a3)',text:'Bookmarked positions'})
        )
      ),
      h('div',{class:'row'},closeBtn)
    );
    dialog.addEventListener('cancel',()=>dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }
  const navigation=h('div',{class:'reader-navigation'},prev,toc,next,bookmarks,action('Toggle section bookmark',()=>{if(!source)return;const state=readingState(source.reading,source.text);const offset=parts[index].start;if(state.bookmarks.includes(offset)){source.reading={...state,bookmarks:state.bookmarks.filter(n=>n!==offset)};changed();render();notice.textContent='Bookmark removed.';return;}if(state.bookmarks.length>=100)throw Error('This document already has 100 bookmarks.');state.bookmarks.push(offset);source.reading=state;changed();render();notice.textContent='Bookmark saved with this document.';}));
  const root=h('section',{class:'reader-overlay',role:'dialog','aria-modal':true,'aria-label':'Deep reader',hidden:true},
    h('header',{class:'reader-header'},title,ocrFileInput,action('Scan/OCR',()=>ocrFileInput.click()),...(ocrStatus?.element?[ocrStatus.element]:[]),action('Read aloud',()=>{if(!source)return;const key='anf-listen-'+source.name+'-'+parts[index].start;let start=0;try{start=Number(localStorage.getItem(key))||0;}catch{}audio.load(source.text.slice(parts[index].start),start);if(listenTimer)clearInterval(listenTimer);listenTimer=setInterval(()=>{try{localStorage.setItem(key,String(audio.index()));}catch{}if(audio.root.hidden&&listenTimer){clearInterval(listenTimer);listenTimer=undefined;}},2000);}),action('Stats',()=>showReadingStats()),findBtn,zenBtn,exit),
    searchBar,
    h('div',{class:'reader-controls'},theme,font,size,line,width,bionicBtn),
    h('div',{class:'reader-nav-slot'},navigation),
    progress,meter,h('div',{class:'reader-body'},page,h('aside',{class:'reader-aside'},h('h3',{text:'Highlights & notes'}),h('p',{text:'Select up to 2,000 characters in this section, then save a highlight.'}),color,note,
      action('Save highlight',()=>{if(!source||!selection)throw Error('Select an excerpt in the document first.');source.reading=addHighlight(readingState(source.reading,source.text),source.text,selection.start,selection.end,color.value as Highlight['color'],note.value,crypto.randomUUID());note.value='';changed();render();notice.textContent='Highlight and note saved.';}),
      action('Clip selection to writing',()=>{if(!source||!selection)throw Error('Select an excerpt first.');clip(source.text.slice(selection.start,selection.end),source.name);notice.textContent='Excerpt appended to your writing draft.';}),
      action('Ask local AI about selection',()=>{if(!source||!selection)throw Error('Select an excerpt first.');if(!ask)throw Error('Local AI is unavailable.');const text=source.text.slice(selection.start,selection.end),name=source.name;close();ask(text,name);}),
      action('Clip this section to writing',()=>{if(source){clip(source.text.slice(parts[index].start,parts[index].end),source.name);notice.textContent='Section appended to your writing draft.';}}),
      action('Add to reading queue',()=>{if(!source)return;const q=loadReadingQueue();addToReadingQueue(q,{title:source.name,source:source.name,text:source.text});notice.textContent='Added to reading queue.';}),
      action('Export highlights (.md)',async()=>{if(!source)return;const state=readingState(source.reading,source.text);if(!state.annotations.length){notice.textContent='No highlights in this document yet.';return;}const {formatAnnotationsToMarkdown}=await import('./reader-annotations-export');const md=formatAnnotationsToMarkdown(source.name,source.text,state.annotations);const blob=new Blob([md],{type:'text/markdown;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${source.name.replace(/[\\/:*?"<>|]/g,'_')}-highlights.md`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);notice.textContent=`Exported ${state.annotations.length} highlights as Markdown note.`;}),
      notes)),audio.root,notice,
    h('p',{class:'reader-footnote',text:'Extracted text view. Original page layout, images and some formatting are not shown. Reading notes sync only with document-text sharing; update both devices.'}));
  function saveScroll(){if(scrollTimer)clearTimeout(scrollTimer);if(!source||!scrollKey)return;try{localStorage.setItem(scrollKey,JSON.stringify({section:parts[index].start,top:root.querySelector('.reader-body')!.scrollTop}));}catch{}}
  root.querySelector('.reader-body')?.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(saveScroll,200);});
  function paintTheme(){root.dataset.theme=theme.value}
  function paintType(){page.style.fontFamily=font.value==='serif'?'Georgia, serif':font.value==='mono'?'monospace':'system-ui, sans-serif';page.style.fontSize=size.value+'px';page.style.lineHeight=line.value;page.style.maxWidth=width.value+'px'}
  function saveAppearance(){try{localStorage.setItem('anf-reader-style',JSON.stringify([theme.value,font.value,size.value,line.value,width.value]));}catch{}}
  function appearance(){paintTheme();paintType();saveAppearance()}
  try{const values=JSON.parse(localStorage.getItem('anf-reader-style')||localStorage.getItem('coucou-reader-style')||'null');if(Array.isArray(values))[theme,font,size,line,width].forEach((el,i)=>{if(Array.from(el.options).some(o=>o.value===values[i]))el.value=values[i];});}catch{}
  theme.addEventListener('change',()=>{paintTheme();saveAppearance();});
  for(const el of[font,size,line,width])el.addEventListener('change',()=>{paintType();saveAppearance();});
  function go(n:number){if(!source)return;saveScroll();stopListening();index=Math.max(0,Math.min(n,parts.length-1));const state=readingState(source.reading,source.text);state.offset=parts[index].start;source.reading=state;selection=undefined;changed();render();root.querySelector('.reader-body')!.scrollTop=0;saveScroll();const settings=loadKoreaderSettings();scheduleKoreaderPush(settings,source.text,readingState(source.reading,source.text),msg=>{notice.textContent=msg;});}
  function render(){if(!source)return;const current=parts[index],state=readingState(source.reading,source.text);title.textContent=source.name;toc.value=String(index);prev.disabled=index===0;next.disabled=index===parts.length-1;
    const through=Math.round(current.end/Math.max(1,source.text.length)*100);progress.textContent=`Continue · ${current.label||('Section '+(index+1))} · ${index+1} of ${parts.length} · ${through}% through text · approximately ${Math.max(1,Math.ceil(source.text.slice(current.start).split(/\s+/u).length/220))} minutes remaining`;(meter.firstElementChild as HTMLElement).style.width=through+'%';
    page.replaceChildren();const ranges=state.annotations.filter(a=>a.start<current.end&&a.end>current.start).sort((a,b)=>a.start-b.start);let cursor=current.start;
    for(const a of ranges){const start=Math.max(a.start,cursor),end=Math.min(a.end,current.end);if(end<=start)continue;if(start>cursor)appendText(page,source.text.slice(cursor,start));page.append(h('mark',{'data-color':a.color,title:a.note||'Saved highlight',text:source.text.slice(start,end)}));cursor=end;}if(cursor<current.end)appendText(page,source.text.slice(cursor,current.end));
    bookmarks.replaceChildren(h('option',{value:'',text:'Bookmarks…'}),...state.bookmarks.map(offset=>h('option',{value:offset,text:parts.find(p=>p.start<=offset&&p.end>offset)?.label||'Saved position'})));
    notes.replaceChildren(...state.annotations.filter(a=>a.start>=current.start&&a.start<current.end).map(a=>h('article',{},h('blockquote',{text:a.quote}),h('p',{text:a.note||'Highlight'}),action('Clip excerpt',()=>{if(source)clip(a.quote,source.name);}),action('Remove highlight',()=>{if(source){source.reading={...state,annotations:state.annotations.filter(n=>n.id!==a.id)};changed();render();}}))));
    notice.textContent='';
  }
  function rememberSelection(){const selected=window.getSelection();if(!source||!selected?.rangeCount||selected.isCollapsed)return;const range=selected.getRangeAt(0);if(!page.contains(range.startContainer)||!page.contains(range.endContainer))return;const before=range.cloneRange();before.selectNodeContents(page);before.setEnd(range.startContainer,range.startOffset);const start=parts[index].start+before.toString().length,end=start+range.toString().length;if(end>parts[index].end||end-start>2000){selection=undefined;notice.textContent='Choose up to 2,000 characters within this section.';return;}selection={start,end};notice.textContent='Excerpt selected. Save a highlight or clip it to writing.';}
  page.addEventListener('mouseup',rememberSelection);page.addEventListener('keyup',rememberSelection);page.addEventListener('touchend',rememberSelection);document.addEventListener('selectionchange',()=>{if(!root.hidden)rememberSelection();});
  toc.addEventListener('change',()=>go(Number(toc.value)));bookmarks.addEventListener('change',()=>{if(bookmarks.value!=='')go(Math.max(0,parts.findIndex(p=>p.end>Number(bookmarks.value))));});
  let navMode:ReaderNavMode='open';
  const readingBody=root.querySelector('.reader-body') as HTMLElement;
  let readingScroll=0,pinningScroll=false,freezeReadingScroll=false;
  readingBody.addEventListener('scroll',()=>{if(!pinningScroll&&!freezeReadingScroll)readingScroll=readingBody.scrollTop;},{passive:true});
  function armReadingPlace(){readingScroll=readingBody.scrollTop;freezeReadingScroll=true;}
  function keepReadingPlace(){pinningScroll=true;if(readingBody.scrollTop!==readingScroll)readingBody.scrollTop=readingScroll;pinningScroll=false;}
  function paintNav(next:ReaderNavMode){navMode=next;root.dataset.nav=next;navigation.toggleAttribute('inert',next==='collapsed');}
  function setNavMode(next:ReaderNavMode){if(next===navMode)return;if(next==='collapsed'&&navigation.contains(document.activeElement))page.focus({preventScroll:true});paintNav(next);}
  paintNav('open');
  page.addEventListener('pointerdown',armReadingPlace);
  root.addEventListener('focusin',e=>{const node=e.target;if(!(node instanceof Node))return;const zone=readerNavZone(page.contains(node),navigation.contains(node));if(zone==='page'){keepReadingPlace();requestAnimationFrame(()=>{keepReadingPlace();requestAnimationFrame(()=>{keepReadingPlace();freezeReadingScroll=false;});});}else freezeReadingScroll=false;setNavMode(readerNavModeAfterFocus(navMode,zone));});
  root.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Tab')armReadingPlace();const field=(e.target as HTMLElement|null)?.closest('input,textarea,select');if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();toggleSearch();return;}if(e.key==='Escape'){e.preventDefault();close();}else if(readerNavToggleShortcut(e)){e.preventDefault();setNavMode(nextReaderNavMode(navMode));}else if(!field&&e.key==='ArrowLeft'){e.preventDefault();go(index-1);}else if(!field&&e.key==='ArrowRight'){e.preventDefault();go(index+1);}if(e.key==='Tab'){const items=Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled),select,textarea,[tabindex="0"]')).filter(el=>!el.closest('[inert]'));const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus({preventScroll:true});}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus({preventScroll:true});}}});
  return{root,close,open(s:ReadingSource){try{paintNav('open');const state=readingState(s.reading,s.text);source=s;let hash=2166136261;for(let i=0;i<s.text.length;i++)hash=Math.imul(hash^s.text.charCodeAt(i),16777619);scrollKey='coucou-scroll-'+(hash>>>0)+'-'+s.text.length;parts=sections(s.text);index=Math.max(0,parts.findIndex(p=>p.end>state.offset));selection=undefined;previousFocus=document.activeElement as HTMLElement;toc.replaceChildren(...parts.map((p,i)=>h('option',{value:i,text:p.label})));root.hidden=false;appearance();render();void ocrStatus?.refresh();try{const position=JSON.parse(localStorage.getItem(scrollKey)||'null');if(position?.section===parts[index].start&&Number.isFinite(position.top)&&position.top>=0)root.querySelector('.reader-body')!.scrollTop=position.top;else root.querySelector('.reader-body')!.scrollTop=0;}catch{}exit.focus();void (async()=>{if(!source)return;const settings=loadKoreaderSettings();const merged=await koreaderOnReaderOpen(settings,source.text,readingState(source.reading,source.text),msg=>{notice.textContent=msg;});source.reading=merged;index=Math.max(0,parts.findIndex(p=>p.end>merged.offset));render();changed();})();}catch(e){notify(String(e));}}};
}
