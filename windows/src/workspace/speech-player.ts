import {h} from '../views/dom';
import {
  createNeuralUtterancePlayer,
  getNeuralSpeechRegistration,
  neuralSpeechEnabled,
  type NeuralSpeechRegistration,
  type NeuralSpeakOutcome,
  type NeuralUtterancePlayer,
} from './neural-speech';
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
 const native=(window as unknown as {AnFAndroid?:{speakPart?:(text:string,rate:number,id:string)=>void;stopSpeaking?:()=>void}}).AnFAndroid;
 const progress=h('input',{type:'range',min:0,max:0,value:0,'aria-label':'Read-aloud sentence'}),info=h('span',{role:'status',text:'Read aloud'}),rate=h('select',{'aria-label':'Reading speed'},...[.75,1,1.25,1.5,1.75,2,2.5].map(n=>h('option',{value:n,text:n+'×'})));rate.value='1';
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
   if(native?.speakPart){const timer=setTimeout(()=>{if(request!==token)return;stop();info.textContent='Voice unavailable. Check installed speech data.';},watchdogMsFor(parts[index],Number(rate.value)));(window as unknown as {coucouSpeechError:(id:string)=>void}).coucouSpeechError=id=>{if(id===String(request)){clearTimeout(timer);stop();info.textContent='Voice unavailable. Check installed speech data.';}};(window as unknown as {coucouSpeechDone:(id:string)=>void}).coucouSpeechDone=id=>{if(id===String(request)){clearTimeout(timer);done();}};native.speakPart(parts[index],Number(rate.value),String(request));}
   else if(window.speechSynthesis){const utterance=new SpeechSynthesisUtterance(parts[index]);utterance.rate=Number(rate.value);let started=false;const timer=setTimeout(()=>{if(request!==token||started)return;window.speechSynthesis?.cancel();stop();info.textContent='Voice unavailable. Check installed speech data.';},watchdogMs);utterance.onstart=()=>{started=true;clearTimeout(timer);};utterance.onend=()=>{clearTimeout(timer);done();};utterance.onerror=()=>{clearTimeout(timer);if(request===token){stop();info.textContent='Voice unavailable. Check installed speech data.';}};window.speechSynthesis.speak(utterance);}
   else{stop();info.textContent='Read-aloud is unavailable on this device.';}}
 async function speakNeural(engine:NeuralUtterancePlayer,request:number):Promise<NeuralSpeakOutcome|'timeout'>{
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{return await Promise.race([engine.speak(parts[index],Number(rate.value),request,()=>token),new Promise<'timeout'>(resolve=>{timer=setTimeout(()=>resolve('timeout'),neuralTimeoutMs);})]);}
   finally{if(timer!==undefined)clearTimeout(timer);}
 }
 function speak(){if(!parts.length)return;playing=true;play.textContent='Pause';const request=++token;neuralPlayer?.stop();native?.stopSpeaking?.();window.speechSynthesis?.cancel();update();const done=()=>{if(request!==token||!playing)return;if(index+1<parts.length){index++;speak();}else{stop();info.textContent='Reading complete.';}};
   void (async()=>{const engine=neuralEngine();if(engine){const outcome=await speakNeural(engine,request);if(request!==token||!playing)return;if(outcome==='ok'){done();return;}if(outcome==='cancelled')return;if(outcome==='timeout')neuralPlayer?.stop();}speakSystem(request,done);})();}
 const play=button('Play',()=>playing?stop():speak());
 const root=h('div',{class:'speech-player',hidden:true},info,button('Previous sentence',()=>{index=Math.max(0,index-1);if(playing)speak();else update();}),play,button('Next sentence',next),progress,rate,button('Close audio',()=>{stop();root.hidden=true;}));
 progress.addEventListener('input',()=>{index=Number(progress.value);if(playing)speak();else update();});rate.addEventListener('change',()=>{if(playing)speak();});
 return{root,stop,index:()=>index,load(text:string,start=0){stop();parts=sentences(text);index=Math.max(0,Math.min(parts.length-1,start|0));progress.max=String(Math.max(0,parts.length-1));root.hidden=false;update();if(parts.length)speak();}};
}
