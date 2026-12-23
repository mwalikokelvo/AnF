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
    assert.deepEqual(await page.evaluate(()=>window.__previewSinks),{speech:[],model:[],logs:[],mutations:[]});
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
    assert.deepEqual(external,[]);
    await fx.closeContext(context);
  }
  console.log('Passed typed wake previews at 1280 and 390: no speech/model/log/reminder mutation/storage/external request.');
}finally{await fx.close();}
