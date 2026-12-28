// Free-host fit checker. Functioning, not a poster: the user enters a
// real workload (RAM, disk, hours/month, always-on, card tolerance,
// root/SSH, persistent disk) and every candidate is actually evaluated
// against it. Figures checked against provider docs Dec 27, 2026;
// source URL + checked date travel with each candidate and stale
// figures (>45 days) are flagged, never presented as current.
// Local only: AnF signs up for nothing, adds no card, calls no provider.
export type HostJob='always-on'|'burst'|'small-service';
export interface FreeHostCandidate{id:string;name:string;kind:string;vcpus:number;ramGb:number;diskGb:number;cardRequired:boolean;maxRunMinutes:number|null;idlePauseMinutes:number|null;cpuThrottled:boolean;monthlyHours:number|null;persistentDisk:boolean;rootSsh:boolean;checkedAt:string;sourceUrl:string;note:string}
export const FREE_HOST_CANDIDATES:FreeHostCandidate[]=[
{id:'instabox-free',name:'InstaBox Free',kind:'burst machine',vcpus:4,ramGb:8,diskGb:20,cardRequired:true,maxRunMinutes:480,idlePauseMinutes:30,cpuThrottled:true,monthlyHours:null,persistentDisk:true,rootSsh:true,checkedAt:'2026-12-27',sourceUrl:'https://instabox.sh/docs/account/limits#machine-specs',note:'Real 4 vCPU/8 GiB/20 GiB, root+SSH. New free accounts add a card first (not charged). Run starts 120 min, grows to 480, then cooldown; idle pause fixed 30 min; sustained CPU about 1 vCPU. Burst workbench, not always-on.'},
{id:'oracle-always-free',name:'Oracle Always Free (ARM)',kind:'VM',vcpus:2,ramGb:12,diskGb:200,cardRequired:true,maxRunMinutes:null,idlePauseMinutes:null,cpuThrottled:false,monthlyHours:744,persistentDisk:true,rootSsh:true,checkedAt:'2026-12-27',sourceUrl:'https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm',note:'Halved June 2026: 2 OCPU/12 GB always-free tenancy (older 4/24 guides are stale). Idle reclaim after 7 low-use days. Signup rejection is the real wall; capacity varies by region.'},
{id:'render-free',name:'Render Free web service',kind:'web service',vcpus:0.1,ramGb:0.5,diskGb:0,cardRequired:false,maxRunMinutes:null,idlePauseMinutes:15,cpuThrottled:true,monthlyHours:750,persistentDisk:false,rootSsh:false,checkedAt:'2026-12-27',sourceUrl:'https://render.com/articles/do-render-apps-sleep-or-have-cold-starts',note:'512 MB/0.1 CPU, 750 instance-hours/month, spins down after 15 idle minutes, about a minute to wake, filesystem lost on spin-down. Demo service, not a host.'},
{id:'northflank-sandbox',name:'Northflank Sandbox',kind:'platform',vcpus:0.5,ramGb:1,diskGb:0,cardRequired:true,maxRunMinutes:null,idlePauseMinutes:null,cpuThrottled:false,monthlyHours:744,persistentDisk:false,rootSsh:false,checkedAt:'2026-12-27',sourceUrl:'https://northflank.com/pricing',note:'Up to $20/month resources: 2 services, 2 jobs, 1 database, always-on no sleeping. Payment method required to start; usage beyond allowance bills. Smallest always-on shape about 0.5 vCPU/1 GB within allowance.'},
{id:'cloudflare-workers-free',name:'Cloudflare Workers Free',kind:'serverless',vcpus:0,ramGb:0.125,diskGb:1,cardRequired:false,maxRunMinutes:null,idlePauseMinutes:null,cpuThrottled:true,monthlyHours:null,persistentDisk:false,rootSsh:false,checkedAt:'2026-12-27',sourceUrl:'https://developers.cloudflare.com/workers/platform/limits/',note:'100,000 requests/day, 10 ms CPU/request, 128 MB memory. Excellent relay/API edge (KevoRoom relay runs here); not a VM, no long jobs, no SSH.'},
{id:'gcp-e2-micro',name:'Google Cloud e2-micro Always Free',kind:'VM',vcpus:2,ramGb:1,diskGb:30,cardRequired:true,maxRunMinutes:null,idlePauseMinutes:null,cpuThrottled:true,monthlyHours:744,persistentDisk:true,rootSsh:true,checkedAt:'2026-12-27',sourceUrl:'https://cloud.google.com/free',note:'1 GB RAM, 30 GB standard disk, 3 US regions only, shared CPU about 25% sustained, 1 GB/month premium egress. Billing account required; public IPv4 can bill about $3.65/month — not quite $0 with default config.'},
{id:'hf-spaces-cpu-basic',name:'Hugging Face Spaces CPU Basic',kind:'app space',vcpus:2,ramGb:16,diskGb:50,cardRequired:true,maxRunMinutes:null,idlePauseMinutes:2880,cpuThrottled:false,monthlyHours:null,persistentDisk:false,rootSsh:false,checkedAt:'2026-12-27',sourceUrl:'https://huggingface.co/docs/hub/llms-full/spaces.txt',note:'Price-list trap: 2 vCPU/16 GB hardware listed FREE, but creating a Gradio/Docker compute Space needs PRO $9/month. Disk not persistent, sleeps after 48h idle. Static Spaces free for everyone.'},
];
export interface Workload{label:string;ramGb:number;diskGb:number;hoursPerMonth:number;alwaysOn:boolean;cardOk:boolean;needsRoot:boolean;needsPersistent:boolean}
export const WORKLOAD_PRESETS:Record<string,Workload>={
'kevoroom-relay':{label:'KevoRoom relay (small always-on API)',ramGb:0.1,diskGb:1,hoursPerMonth:744,alwaysOn:true,cardOk:false,needsRoot:false,needsPersistent:false},
'mausbot-host':{label:'MausBot / agent host (always-on, root)',ramGb:4,diskGb:20,hoursPerMonth:744,alwaysOn:true,cardOk:true,needsRoot:true,needsPersistent:true},
'model-burst':{label:'Model/build burst (8h sessions)',ramGb:8,diskGb:20,hoursPerMonth:100,alwaysOn:false,cardOk:true,needsRoot:true,needsPersistent:true},
'small-service':{label:'Small always-on service',ramGb:0.5,diskGb:2,hoursPerMonth:744,alwaysOn:true,cardOk:false,needsRoot:false,needsPersistent:true},
};
export interface FitVerdict{candidate:FreeHostCandidate;job:HostJob;fits:boolean;score:number;headline:string;blockers:string[];warnings:string[]}
const jobWorkload=(job:HostJob):Workload=>job==='always-on'?{label:job,ramGb:2,diskGb:10,hoursPerMonth:744,alwaysOn:true,cardOk:true,needsRoot:false,needsPersistent:true}:job==='burst'?{label:job,ramGb:2,diskGb:10,hoursPerMonth:100,alwaysOn:false,cardOk:true,needsRoot:false,needsPersistent:false}:{label:job,ramGb:0.5,diskGb:1,hoursPerMonth:744,alwaysOn:true,cardOk:true,needsRoot:false,needsPersistent:false};
export function evaluateWorkload(c:FreeHostCandidate,w:Workload,today='2026-12-27'):FitVerdict{
 const blockers:string[]=[];const warnings:string[]=[];
 if(c.ramGb<w.ramGb)blockers.push(`RAM ${c.ramGb} GB < needed ${w.ramGb} GB`);
 if(c.diskGb<w.diskGb)blockers.push(`disk ${c.diskGb} GB < needed ${w.diskGb} GB`);
 if(w.alwaysOn&&c.maxRunMinutes!==null)blockers.push(`runs cap at ${c.maxRunMinutes} minutes, then cooldown — cannot stay up`);
 if(w.alwaysOn&&c.idlePauseMinutes!==null&&c.idlePauseMinutes<1440)blockers.push(`auto-pauses after ${c.idlePauseMinutes} idle minutes`);
 if(c.monthlyHours!==null&&w.hoursPerMonth>c.monthlyHours)blockers.push(`needs ${w.hoursPerMonth} h/month, allowance ${c.monthlyHours} h`);
 if(!w.cardOk&&c.cardRequired)blockers.push('payment card required before first use, and card is not acceptable for this workload');
 if(w.needsRoot&&!c.rootSsh)blockers.push('no root/SSH — not a machine you control');
 if(w.needsPersistent&&!c.persistentDisk)blockers.push('disk is ephemeral — data lost on restart/spin-down');
 if(c.cardRequired&&w.cardOk)warnings.push('a payment card must be added before first use (verify your spending cap)');
 if(c.cpuThrottled)warnings.push('sustained CPU throttled/shared below headline vCPUs');
 if(c.idlePauseMinutes!==null&&!w.alwaysOn)warnings.push(`pauses after ${c.idlePauseMinutes} idle minutes`);
 const ageDays=Math.floor((Date.parse(today)-Date.parse(c.checkedAt))/86400000);
 if(ageDays>45)warnings.push(`figures checked ${c.checkedAt} (${ageDays} days ago) — STALE, re-check source before acting`);
 const fits=blockers.length===0;
 const score=Math.max(0,100-blockers.length*25-warnings.length*5);
 return{candidate:c,job:w.alwaysOn?'always-on':'burst',fits,score,headline:fits?`${c.name}: fits "${w.label}" on figures checked ${c.checkedAt}.`:`${c.name}: does not fit "${w.label}" — ${blockers[0]}.`,blockers,warnings};
}
export function evaluateFit(c:FreeHostCandidate,job:HostJob):FitVerdict{const v=evaluateWorkload(c,jobWorkload(job));return{...v,job};}
export function rankForWorkload(w:Workload,today='2026-12-27'):FitVerdict[]{return FREE_HOST_CANDIDATES.map(c=>evaluateWorkload(c,w,today)).sort((a,b)=>Number(b.fits)-Number(a.fits)||b.score-a.score);}
export function renderFreeHostText(job:HostJob):string{return renderWorkloadText(jobWorkload(job));}
export function renderWorkloadText(w:Workload,today='2026-12-27'):string{
 const lines=[`FREE-HOST FIT — workload: ${w.label}`,`Needs: ${w.ramGb} GB RAM, ${w.diskGb} GB disk, ${w.hoursPerMonth} h/month${w.alwaysOn?', always-on':''}${w.cardOk?'':', NO card'}${w.needsRoot?', root/SSH':''}${w.needsPersistent?', persistent disk':''}`,'Headline specs are advertising; card gate, run cap, idle pause, hours and persistence decide.',''];
 for(const v of rankForWorkload(w,today)){const c=v.candidate;
  lines.push(`${v.fits?'[fits]':'[no]  '} ${c.name} (${c.kind}) score ${v.score} — ${c.vcpus} vCPU, ${c.ramGb} GB RAM, ${c.diskGb} GB disk${c.cardRequired?', card required':', no card'}${c.maxRunMinutes!==null?`, max run ${c.maxRunMinutes} min`:''}${c.idlePauseMinutes!==null?`, idle pause ${c.idlePauseMinutes} min`:''} (checked ${c.checkedAt})`);
  for(const b of v.blockers)lines.push(`       blocker: ${b}`);
  for(const x of v.warnings)lines.push(`       warning: ${x}`);
  lines.push(`       ${c.note}`);lines.push(`       source: ${c.sourceUrl}`);}
 lines.push('','Figures checked against provider docs on dates shown; free tiers shrink — re-check source before signing up. AnF signs up for nothing and adds no card.');
 return lines.join('\n');
}
