import {h} from '../views/dom';
import {
  createNeuralUtterancePlayer,
  getNeuralSpeechRegistration,
  neuralSpeechEnabled,
  type NeuralSpeechRegistration,
  type NeuralSpeakOutcome,
  type NeuralUtterancePlayer,
} from './neural-speech';
import {NARRATION_PRESETS,narrationPreset,pickHqVoice} from './radar-core';
export function sentences(text:string){return(text.match(/[^.!?\n]+(?:[.!?]+["”’']*|\n|$)/gu)||[text]).flatMap(s=>{const parts:string[]=[];for(let start=0;start<s.length;){let end=Math.min(s.length,start+1800);if(end<s.length&&/[\uD800-\uDBFF]/.test(s[end-1]))end--;parts.push(s.slice(start,end));start=end;}return parts;}).filter(s=>s.trim());}
export type SpeechPlayerNeuralOptions = Partial<Pick<NeuralSpeechRegistration, 'disk' | 'provider' | 'config'>> & {
  /** ms to wait for system speech to start; floor for the native completion bound. Default 10000. */
  watchdogMs?: number;
  /** ms to wait for the neural engine for one sentence before falling back to system speech. Default 30000. */
  neuralTimeoutMs?: number;
};
export function createSpeechPlayer(neural?: SpeechPlayerNeuralOptions){
 let parts:string[]=[],index=0,playing=false,token=0;
 const watchdogMs = neural?.watchdogMs ?? 10000;
 const neuralTimeoutMs = neural?.neuralTimeoutMs ?? 30000;
 let neuralPlayer:ReturnType<typeof createNeuralUtterancePlayer>|undefined;
 const native=(window as unknown as {AnFAndroid?:{speakPart?:(text:string,rate:number,id:string)=>void;stopSpeaking?:()=>void;voicesJson?:()=>string;setVoice?:(name:string,pitch:number)=>void}}).AnFAndroid;
 const progress=h('input',{type:'range',min:0,max:0,value:0,'aria-label':'Read-aloud sentence'}),info=h('span',{role:'status',text:'Read aloud'}),rate=h('select',{'aria-label':'Reading speed'},...[.75,.8,.92,1,1.25,1.5,1.75,2,2.5].map(n=>h('option',{value:n,text:n+'×'})));rate.value='1';
 // Voice picker: real system/native voices only. The voice pack is
 // preview-only in this build and is never labelled as a system voice.
 const voiceSelect=h('select',{'aria-label':'Reading voice'});
 const pitch=h('select',{'aria-label':'Voice pitch'},...[['0.8','Lower pitch'],['0.9','Slightly lower pitch'],['1','Normal pitch'],['1.2','Higher pitch']].map(([value,text])=>h('option',{value,text})));
 const stored=(key:string)=>{try{return localStorage.getItem(key)||'';}catch{return '';}};
 const store=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{}};
 if(stored('anf-reader-rate'))rate.value=stored('anf-reader-rate');
 if(stored('anf-reader-pitch'))pitch.value=stored('anf-reader-pitch');
 let systemVoices:SpeechSynthesisVoice[]=[];
 function chosenVoice(){return systemVoices.find(v=>v.voiceURI===voiceSelect.value||v.name===voiceSelect.value);}
 function applyNativeVoice(){try{native?.setVoice?.(voiceSelect.value||stored('anf-reader-voice'),Number(pitch.value)||1);}catch{}}
 function populateVoices(){
   const wanted=stored('anf-reader-voice');
   let names:{value:string;label:string}[]=[];
   try{const raw=native?.voicesJson?.();if(raw)names=(JSON.parse(raw) as {name:string;locale?:string;network?:boolean;installed?:boolean}[]).map(v=>({value:v.name,label:v.name+(v.locale?' ('+v.locale+')':'')+(v.network?' — network voice, not used for phone-brain replies':v.installed===false?' — voice data not installed':' — offline voice')}));}catch{}
   if(!names.length&&window.speechSynthesis?.getVoices){systemVoices=window.speechSynthesis.getVoices();names=systemVoices.map(v=>({value:v.voiceURI||v.name,label:v.name+' ('+v.lang+')'+(v.default?' — default':'')+(v.localService?' — offline voice':' — network voice, not used for phone-brain replies')}));}
   voiceSelect.innerHTML='';
   voiceSelect.append(h('option',{value:'',text:names.length?'System default voice':'No voices listed on this device'}));
   for(const n of names)voiceSelect.append(h('option',{value:n.value,text:n.label}));
   if(wanted&&names.some(n=>n.value===wanted))voiceSelect.value=wanted;
   else if(wanted&&names.length)store('anf-reader-voice','');
   applyNativeVoice();
 }
 populateVoices();
 try{window.speechSynthesis?.addEventListener?.('voiceschanged',populateVoices);}catch{}
 const button=(text:string,fn:()=>void)=>h('button',{text,type:'button',onclick:fn});
 function resolveNeuralRegistration():NeuralSpeechRegistration|null{
   if(!neuralSpeechEnabled())return null;
   if(neural?.provider&&neural.disk&&neural.config)return neural as NeuralSpeechRegistration;
   return getNeuralSpeechRegistration();
 }
 function neuralEngine(){const reg=resolveNeuralRegistration();if(!reg)return undefined;neuralPlayer??=createNeuralUtterancePlayer(reg);return neuralPlayer;}
 function stop(){playing=false;token++;neuralPlayer?.stop();native?.stopSpeaking?.();window.speechSynthesis?.cancel();play.textContent='Play';}
 function next(){index=Math.min(parts.length-1,index+1);if(playing)speak();else update();}
 function update(){progress.value=String(index);info.textContent=parts.length?`Sentence ${index+1} of ${parts.length}`:'No text to read';}
 function speakSystem(request:number,done:()=>void){
   // Native speech reports only completion, never start: bound the wait by sentence length (750 ms/word ≈ 80 wpm, slower than any working voice) so a native call that never reports back is surfaced instead of stuck on Pause forever.
   const watchdogMsFor=(text:string,rate:number)=>Math.max(watchdogMs,Math.ceil(text.trim().split(/\s+/).filter(Boolean).length*750/Math.max(rate,0.25)));
   if(native?.speakPart){const timer=setTimeout(()=>{if(request!==token)return;stop();info.textContent='Voice unavailable. Check installed speech data.';},watchdogMsFor(parts[index],Number(rate.value)));(window as unknown as {coucouSpeechError:(id:string)=>void}).coucouSpeechError=id=>{if(id===String(request)){clearTimeout(timer);stop();info.textContent='Voice unavailable. Check installed speech data.';}};(window as unknown as {coucouSpeechDone:(id:string)=>void}).coucouSpeechDone=id=>{if(id===String(request)){clearTimeout(timer);done();}};applyNativeVoice();native.speakPart(parts[index],Number(rate.value),String(request));}
   else if(window.speechSynthesis){const utterance=new SpeechSynthesisUtterance(parts[index]);utterance.rate=Number(rate.value);utterance.pitch=Number(pitch.value)||1;const voice=chosenVoice();if(voice){utterance.voice=voice;utterance.lang=voice.lang;}let started=false;const timer=setTimeout(()=>{if(request!==token||started)return;window.speechSynthesis?.cancel();stop();info.textContent='Voice unavailable. Check installed speech data.';},watchdogMs);utterance.onstart=()=>{started=true;clearTimeout(timer);};utterance.onend=()=>{clearTimeout(timer);done();};utterance.onerror=()=>{clearTimeout(timer);if(request===token){stop();info.textContent='Voice unavailable. Check installed speech data.';}};window.speechSynthesis.speak(utterance);}
   else{stop();info.textContent='Read-aloud is unavailable on this device.';}}
 async function speakNeural(engine:NeuralUtterancePlayer,request:number):Promise<NeuralSpeakOutcome|'timeout'>{
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{return await Promise.race([engine.speak(parts[index],Number(rate.value),request,()=>token),new Promise<'timeout'>(resolve=>{timer=setTimeout(()=>resolve('timeout'),neuralTimeoutMs);})]);}
   finally{if(timer!==undefined)clearTimeout(timer);}
 }
 function speak(){if(!parts.length)return;playing=true;play.textContent='Pause';const request=++token;neuralPlayer?.stop();native?.stopSpeaking?.();window.speechSynthesis?.cancel();update();const done=()=>{if(request!==token||!playing)return;if(index+1<parts.length){index++;speak();}else{stop();info.textContent='Reading complete.';}};
   void (async()=>{const engine=neuralEngine();if(engine){const outcome=await speakNeural(engine,request);if(request!==token||!playing)return;if(outcome==='ok'){done();return;}if(outcome==='cancelled')return;if(outcome==='timeout')neuralPlayer?.stop();}speakSystem(request,done);})();}
 const play=button('Play',()=>playing?stop():speak());
 const preview=button('Preview voice',()=>{stop();const text='Hello, this is the voice that will read to you.';applyNativeVoice();info.textContent='Previewing voice…';if(native?.speakPart){(window as unknown as {coucouSpeechError:(id:string)=>void}).coucouSpeechError=id=>{if(id==='voice-preview')info.textContent='Voice unavailable. Check installed speech data.';};(window as unknown as {coucouSpeechDone:(id:string)=>void}).coucouSpeechDone=id=>{if(id==='voice-preview')info.textContent='Voice preview finished.';};native.speakPart(text,Number(rate.value),'voice-preview');}else if(window.speechSynthesis){window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=Number(rate.value);u.pitch=Number(pitch.value)||1;const voice=chosenVoice();if(voice){u.voice=voice;u.lang=voice.lang;}u.onend=()=>{info.textContent='Voice preview finished.';};u.onerror=()=>{info.textContent='Voice unavailable. Check installed speech data.';};window.speechSynthesis.speak(u);}else{info.textContent='Read-aloud is unavailable on this device.';}});
 const preset=h('select',{'aria-label':'Narration preset'},h('option',{value:'',text:'Narration preset…'}),...NARRATION_PRESETS.map(pr=>h('option',{value:pr.id,text:pr.label})));
 if(stored('anf-reader-preset'))preset.value=stored('anf-reader-preset');
 preset.addEventListener('change',()=>{const pr=narrationPreset(preset.value);if(!pr)return;rate.value=String(pr.rate);pitch.value=String(pr.pitch);store('anf-reader-rate',rate.value);store('anf-reader-pitch',pitch.value);store('anf-reader-preset',pr.id);let voiceNote='';if(pr.preferHqVoice){populateVoices();const listed=Array.from(voiceSelect.options).filter(o=>o.value).map(o=>({name:o.textContent||o.value,value:o.value,localService:/offline voice/.test(o.textContent||'')}));const hq=pickHqVoice(listed);if(hq){voiceSelect.value=hq.value;store('anf-reader-voice',voiceSelect.value);voiceNote=' Voice: '+hq.name+'.';}else voiceNote=' No HQ voice is installed, so the current voice stays.';}applyNativeVoice();info.textContent=pr.label+' — '+pr.note+voiceNote;if(playing)speak();});
 const packNote=h('p',{class:'speech-voice-note',text:'Voice pack: pack samples are preview-only in this build and cannot read books yet. The voices above are system voices, not pack voices.'});
 const root=h('div',{class:'speech-player',hidden:true},info,button('Previous sentence',()=>{index=Math.max(0,index-1);if(playing)speak();else update();}),play,button('Next sentence',next),progress,rate,button('Close audio',()=>{stop();root.hidden=true;}),voiceSelect,pitch,preset,preview,packNote);
 progress.addEventListener('input',()=>{index=Number(progress.value);if(playing)speak();else update();});rate.addEventListener('change',()=>{store('anf-reader-rate',rate.value);if(playing)speak();});
 voiceSelect.addEventListener('change',()=>{store('anf-reader-voice',voiceSelect.value);applyNativeVoice();if(playing)speak();});
 pitch.addEventListener('change',()=>{store('anf-reader-pitch',pitch.value);applyNativeVoice();if(playing)speak();});
 return{root,stop,index:()=>index,load(text:string,start=0){populateVoices();stop();parts=sentences(text);index=Math.max(0,Math.min(parts.length-1,start|0));progress.max=String(Math.max(0,parts.length-1));root.hidden=false;update();if(parts.length)speak();}};
}
