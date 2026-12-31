// Actual workspace layout + recorded IPC only; no native child or playback.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {start,go} from './fixture.mjs';

const result={browserFixture:true,nativeChildVerified:false,physicalAudioVerified:false,sizes:[]};
const shots=process.env.ANF_SPOTUBE_BOUNDS_SHOTS;
const fx=await start();
async function screenshot(page,name,sample) {
 if(!shots)return;
 await mkdir(shots,{recursive:true});
 // The native child is deliberately not running. Mark the actual IPC bounds
 // in the proof only; don't present the underlying browser as Spotube.
 if(sample)await page.evaluate(({bounds,scale})=>{
  const marker=document.createElement('div'); marker.id='spotube-fixture-bounds';
  marker.setAttribute('aria-hidden','true'); marker.textContent='Fixture: native child bounds';
  Object.assign(marker.style,{position:'fixed',zIndex:9999,pointerEvents:'none',boxSizing:'border-box',
   left:bounds.x/scale+'px',top:bounds.y/scale+'px',width:bounds.width/scale+'px',height:bounds.height/scale+'px',
   border:'2px dashed #a3e5cd',background:'#142427ed',color:'#f3f5f4',padding:'8px',fontSize:'14px'});
  document.body.append(marker);
 },sample);
 try{await page.screenshot({path:path.join(shots,name+'.png')});}
 finally{if(sample)await page.locator('#spotube-fixture-bounds').evaluate(el=>el.remove());}
}
function check(sample,label) {
 const {bounds,headingBottom,footerTop,footerBottom,dockTop,railRight,scale}=sample;
 assert(bounds.x/scale>=railRight,label+': Native music overlaps the navigation rail');
 assert(bounds.y/scale>=headingBottom,label+': Native music overlaps source/header controls');
 assert((bounds.y+bounds.height)/scale<=footerTop,label+': Native music overlaps activity/status bar');
 if(dockTop!==null){
  assert((bounds.y+bounds.height)/scale<=dockTop,label+': Native music overlaps its playback controls');
  assert(footerBottom<=dockTop,label+': The playback dock covers the activity/status footer');
 }
 assert(bounds.width>0&&bounds.height/scale>60,label+': Native music needs usable content space ('+bounds.height/scale+'px)');
}

try{
 for(const [width,height,mode] of [
  [820,749,'pinned'],[820,749,'open'],[820,749,'collapsed'],
  [1024,768,'pinned'],[1024,768,'collapsed'],
  [1280,800,'pinned'],[1280,800,'collapsed'],
 ]){
  const {context,page}=await fx.open({width,height});
  const label=width+'x'+height+'-'+mode;
  try{
   await context.addInitScript(()=>{
    window.__spotubeBounds=[];
    window.__ipc={music_available:()=>true,music_open:({bounds})=>{
     const rect=selector=>document.querySelector(selector)?.getBoundingClientRect();
     const dock=rect('.native-music-player:not([hidden])'), footer=rect('.activity-bar');
     window.__spotubeBounds.push({bounds,headingBottom:rect('.music-heading').bottom,
      footerTop:footer.top,footerBottom:footer.bottom,dockTop:dock?.height?dock.top:null,
      railRight:rect('.history-sidebar').right,scale:devicePixelRatio,
      railMode:document.querySelector('.history-sidebar').dataset.rail,railPinned:document.body.dataset.railPinned});
    },music_control:()=>({hasTrack:!!window.__spotubeWithTrack,playing:false,title:'Synthetic fixture',artist:'',position:0,duration:10000})};
   });
   await fx.reload(page);
   const setup=page.getByRole('region',{name:'Set up offline AI'});
   await setup.waitFor({state:'visible'});
   if(mode==='pinned'){
    await page.locator('.history-sidebar').hover({force:true});
    await page.getByRole('button',{name:'Keep sidebar open (Ctrl+B)',exact:true}).click();
    await page.waitForFunction(()=>document.body.dataset.railPinned==='true');
   }
   await go(page,'music');
   await setup.waitFor({state:'visible'});
   await setup.evaluate(el=>{window.__spotubeSetupBefore=el;});
   await page.getByRole('button',{name:'Open Spotube',exact:true}).click();
   await page.getByText('Spotube ready.',{exact:true}).waitFor();
   if(mode==='open')await page.locator('.history-sidebar').hover({force:true});
   const wantRail=mode==='collapsed'?'collapsed':'open', wantPin=String(mode==='pinned');
   const matching=(docked,previous=0)=>page.waitForFunction(({wantRail,wantPin,docked,previous})=>{
    const samples=window.__spotubeBounds,last=samples.at(-1);
    if(samples.length<=previous||last.railMode!==wantRail||last.railPinned!==wantPin||((last.dockTop!==null)!==docked))return false;
    const layout=document.querySelector('.workspace-layout.has-glass-rail');
    const hub=document.querySelector('.music-hub').getBoundingClientRect();
    return !layout.getAnimations().some(a=>a.transitionProperty==='grid-template-columns'&&a.playState==='running')&&
      Math.abs(last.bounds.x/last.scale-hub.left)<1&&Math.abs(last.bounds.width/last.scale-hub.width)<1;
   },{wantRail,wantPin,docked,previous});
   const last=()=>page.evaluate(()=>window.__spotubeBounds.at(-1));
   await matching(false);
   const sample=await last();
   const row={width,height,mode,...sample};result.sizes.push(row);
   check(sample,label+' (no track)');
   // The same setup card is tucked only while the embed is open, at
   // every size (1280x800 docked otherwise leaves 9px of embed).
   assert.equal(await setup.isVisible(),false,label+': setup card tucked during embed');
   if(mode==='pinned')await screenshot(page,label+'-no-track',sample);

   const previous=await page.evaluate(()=>window.__spotubeBounds.length);
   await page.evaluate(()=>{window.__spotubeWithTrack=true;});
   await page.locator('.native-music-player').waitFor({state:'visible'});
   await matching(true,previous);
   const docked=await last();row.docked=docked;
   check(docked,label+' (docked)');
   if(mode==='pinned')await screenshot(page,label+'-docked',docked);

   if(mode==='pinned'){
    await page.getByRole('button',{name:'Local library',exact:true}).click();
    await setup.waitFor({state:'visible'});
    assert.equal(await setup.evaluate(el=>el===window.__spotubeSetupBefore),true,label+': returning to Local library restores the same setup card');
    assert.equal(await page.locator('.rail-pin').getAttribute('aria-pressed'),'true',label+': the pin preference survives');
    if(width===820)await screenshot(page,label+'-local-setup');
   }
  }finally{await fx.closeContext(context);}
 }
 assert.deepEqual(fx.problems,[]);
 result.passed=true;console.log('PASS: Spotube has usable bounds with the rail collapsed, open or pinned, including docked narrow layouts; setup restores in Local library. Browser/IPC fixture only.');
}catch(error){result.error=String(error);throw error;}
finally{
 if(process.env.ANF_SPOTUBE_BOUNDS_REPORT)await writeFile(process.env.ANF_SPOTUBE_BOUNDS_REPORT,JSON.stringify(result,null,2));
 await fx.close();
}
