// Synthetic text input, no microphone, real speaker, provider, or real reminder.
import assert from 'node:assert/strict';
import { start, go } from './fixture.mjs';
const fx = await start();
try {
  for (const [width,height] of [[1280,800],[390,844]]) {
    const {page,context}=await fx.open({width,height});
    await context.addInitScript(()=>{
      localStorage.setItem('jarvis-allow-online-voices','1');
      window.__previewSinks={speech:[],model:[],logs:[],mutations:[]};
      window.__ipc={
        kevo_log_append:args=>window.__previewSinks.logs.push(args),
        kevo_ask:args=>window.__previewSinks.model.push(args),
        kevo_schedule_create_reminder:args=>window.__previewSinks.mutations.push(args),
        kevo_schedule_cancel_reminder:args=>window.__previewSinks.mutations.push(args),
        kevo_schedule_clear_reminders:args=>window.__previewSinks.mutations.push(args),
      };
      window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[{name:'Synthetic online',lang:'en-US',localService:false}],
        addEventListener(){},removeEventListener(){},cancel(){},
        speak(u){window.__previewSinks.speech.push(u.text);queueMicrotask(()=>{u.onstart?.();u.onend?.()})}
      }});
    });
    const origin=new URL(page.url()).origin;const external=[];
    await page.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      external.push(route.request().url());return route.abort();
    });
    await fx.reload(page);await go(page,'jarvis');
    const input=page.getByRole('textbox',{name:'Type a request for Kevo'});
    const before=await page.evaluate(()=>JSON.stringify(localStorage));
    async function ask(text,expected){
      await input.fill(text);await input.press('Enter');
      await page.getByText(expected,{exact:false}).first().waitFor();
    }
    await ask('Kevo, please plan my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes','Leave by');
    assert.match(await page.locator('#panel-jarvis').textContent(),/Preview only — no alarm set.*7:40.*7:10/);
    const output=page.getByText(/Preview only — no alarm set\. Leave by/).first();
    await output.scrollIntoViewIfNeeded();
    const box=await output.boundingBox();assert.ok(box&&box.x>=0&&box.x+box.width<=width+1);
    await page.screenshot({path:`${process.env.SHOT_DIR || '/tmp'}/wake-preview-${width}.png`});
    await ask('plan my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes','Type: plan my wake');
    await ask('open the library then plan my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes','Type: plan my wake');
    assert.equal(await page.locator('#panel-jarvis').isVisible(),true);
    await ask('plan  my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes','Leave by');
    assert.deepEqual(await page.evaluate(()=>window.__previewSinks),{speech:[],model:[],logs:[],mutations:[]});
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
    assert.deepEqual(external,[]);
    await fx.closeContext(context);
  }
  // Exercise the actual browser recognizer callback, not a direct callback
  // mock. The temporary no-Tauri state selects the browser listener while the
  // desk mounts; restored IPC captures its real diagnostics.
  {
    const {page,context}=await fx.open({width:1280,height:800});
    await context.addInitScript(()=>{
      localStorage.setItem('jarvis-allow-online-voices','1');
      window.__previewSinks={speech:[],model:[],logs:[],mutations:[]};
      window.__ipc={
        kevo_log_append:args=>window.__previewSinks.logs.push(args),
        kevo_ask:args=>window.__previewSinks.model.push(args),
        kevo_schedule_create_reminder:args=>window.__previewSinks.mutations.push(args),
      };
      const systemNow=Date.now.bind(Date);
      window.__clockOffset=0; Date.now=()=>systemNow()+window.__clockOffset;
      window.SpeechRecognition=class{
        constructor(){window.__recognizer=this}
        start(){this.onstart?.()}
        stop(){this.onend?.()}
        abort(){this.onend?.()}
        deliver(text){const result=[{transcript:text}];result.isFinal=true;
          this.onresult?.({resultIndex:0,results:[result]})}
      };
      window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[{name:'Synthetic online',lang:'en-US',localService:false}],
        addEventListener(){},removeEventListener(){},cancel(){},
        speak(u){
          window.__previewSinks.speech.push(u.text);
          if(window.__mutedProbe){
            window.__recognizer.deliver('ordinary synthetic muted phrase');
            window.__recognizer.deliver('plan  my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes');
            window.__mutedProbe=false;
          }
          queueMicrotask(()=>{u.onstart?.();u.onend?.()});
        }
      }});
    });
    const origin=new URL(page.url()).origin;const external=[];
    await page.route('**/*',route=>{
      if(new URL(route.request().url()).origin===origin)return route.continue();
      external.push(route.request().url());return route.abort();
    });
    await fx.reload(page);
    await page.evaluate(()=>{
      const ipc=window.__TAURI_INTERNALS__;
      delete window.__TAURI_INTERNALS__;
      try { document.dispatchEvent(new CustomEvent('anf-switch-view',{detail:'jarvis'})); }
      finally {window.__TAURI_INTERNALS__=ipc}
    });
    await page.getByRole('button',{name:'Turn microphone on'}).click();
    await page.waitForFunction(()=>!!window.__recognizer);
    // Normal and private outside-window phrases, each delivered through
    // recognition.onresult and the production settle timer.
    await page.evaluate(()=>{
      window.__clockOffset+=9000;
      window.__recognizer.deliver('ordinary synthetic outside phrase');
    });
    await page.waitForFunction(()=>window.__previewSinks.logs.some(x=>x.entry?.text==='ordinary synthetic outside phrase'&&x.entry?.reason==='window_closed'));
    const prior=await page.evaluate(()=>window.__previewSinks.logs.length);
    await page.evaluate(()=>window.__recognizer.deliver('plan  my wake tomorrow at 6 AM for 8 AM, prep 30 minutes, travel 20 minutes, buffer 0 minutes'));
    await page.waitForTimeout(1400);
    assert.equal(await page.evaluate(()=>window.__previewSinks.logs.length),prior,'private ignored outside-window request adds no log');
    // A normal command exercises speech and diagnostic sinks. Inject the
    // two recognition events synchronously while the desk is muted.
    await page.evaluate(()=>window.__mutedProbe=true);
    const input=page.getByRole('textbox',{name:'Type a request for Kevo'});
    await input.fill('what time is it');await input.press('Enter');
    await page.waitForFunction(()=>window.__previewSinks.logs.some(x=>x.entry?.text==='ordinary synthetic muted phrase'&&x.entry?.reason==='muted'));
    await page.waitForFunction(()=>window.__previewSinks.logs.some(x=>x.entry?.text==='what time is it'));
    const sinks=await page.evaluate(()=>window.__previewSinks);
    assert.equal(sinks.model.length,0);assert.equal(sinks.mutations.length,0);
    assert.ok(sinks.speech.length>0);
    assert.doesNotMatch(JSON.stringify(sinks),/plan\\s+my\\s+wake|prep 30 minutes|travel 20 minutes/);
    assert.deepEqual(external,[]);
    await fx.closeContext(context);
  }
  console.log('Passed typed wake previews at 1280 and 390 plus ignored browser speech (muted/window_closed): private payload never reached speech/model/log/reminder/storage/external sinks; ordinary ignored and spoken command controls passed.');
}finally{await fx.close();}
