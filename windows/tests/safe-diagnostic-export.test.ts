import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeDiagnosticSummary} from '../src/workspace/jarvis/safe-diagnostic-export.ts';

const secret = 'PRIVATE_SYNTHETIC_SENTINEL';
test('only allowlisted numbers and fixed labels are projected from the reported self-test', () => {
  const source = {
    result:'fail', version:'0.1.67', timestamp:secret, device:secret, graphicsCard:secret,
    requests:[{heard:secret,reply:secret,id:secret}], clipResults:[{keyword:secret}], errors:[secret],
    systemStats:{hostName:secret,os:secret,disks:[{mount:secret}],memoryTotalBytes:8*1024**3,
      memoryAvailableBytes:2*1024**3,memoryUsedBytes:6*1024**3,cpuUsagePercent:42.5},
    wakeClips:{total:20,wakes:17,rate:0.85,secret},lookalikeClips:{total:10,falseWakes:2,secret},
    phase0Checks:[{check:'timer',passed:false,details:secret},{check:secret,passed:true}],
    modelCommandLatencies:{firstModelCommandMs:456,device:secret},firstSpokenSentenceMs:700,
    bargeInStopDelayMs:200, rawLog:secret, account:secret,
  };
  const summary=safeDiagnosticSummary(source)!;
  assert.equal(summary.version,'0.1.67');
  assert.equal(summary.reportedSelfTest,'fail');
  assert.deepEqual(summary.wakeClips,{total:20,wakes:17});
  assert.deepEqual(summary.lookalikeClips,{total:10,falseWakes:2});
  assert.equal(summary.phase0Checks.timer,false);
  assert.equal(summary.phase0Checks.open_app,null);
  assert.equal(summary.reportedSystemSnapshot.memoryTotalMb,8192);
  assert.equal(summary.reportedTimingsMs.firstModelCommand,456);
  assert.equal(summary.verification,'UNVERIFIED');
  assert.equal(summary.coldStartUnderRealLoadMs,null);
  assert(!JSON.stringify(summary).includes(secret));
});
test('invalid or missing fields remain unknown, never zero or a passed check',()=>{
  assert.equal(safeDiagnosticSummary({result:secret}),null);
  assert.equal(safeDiagnosticSummary(null),null);
  assert.equal(safeDiagnosticSummary({result:'pass',version:'1.2.3\n'})?.version,null);
  const summary=safeDiagnosticSummary({result:'could_not_start',version:'1.2.3-'+secret,
    wakeClips:{total:1,wakes:2},lookalikeClips:{total:Infinity,falseWakes:0},
    backgroundClips:{total:1.5,falseWakes:0},systemStats:{memoryTotalBytes:-1,cpuUsagePercent:101},
    phase0Checks:[{check:'stop',passed:true},{check:'stop',passed:true},{check:'timer',passed:1}],
    firstSpokenSentenceMs:NaN,bargeInStopDelayMs:-1,modelCommandLatencies:{firstModelCommandMs:1e20}})!;
  assert.equal(summary.version,null);
  assert.equal(summary.reportedSelfTest,'could_not_start');
  assert.equal(summary.wakeClips,null);
  assert.equal(summary.lookalikeClips,null);
  assert.equal(summary.backgroundClips,null);
  assert(Object.values(summary.reportedSystemSnapshot).every(x=>x===null));
  assert(Object.values(summary.reportedTimingsMs).every(x=>x===null));
  assert(Object.values(summary.phase0Checks).every(x=>x===null));
});

test('native zero-byte measurements are unavailable but zero percentages, counts and timings are valid',()=>{
  const summary=safeDiagnosticSummary({result:'pass',
    systemStats:{memoryTotalBytes:0,memoryAvailableBytes:0,memoryUsedBytes:0,cpuUsagePercent:0},
    wakeClips:{total:0,wakes:0},lookalikeClips:{total:0,falseWakes:0},backgroundClips:{total:0,falseWakes:0},
    firstSpokenSentenceMs:0,bargeInStopDelayMs:0,modelCommandLatencies:{firstModelCommandMs:0}})!;
  assert.deepEqual(summary.reportedSystemSnapshot,{
    memoryTotalMb:null,memoryAvailableMb:null,memoryUsedMb:null,cpuUsagePercent:0,
  });
  assert.deepEqual(summary.reportedTimingsMs,{firstSpokenSentence:0,bargeInStop:0,firstModelCommand:0});
  assert.deepEqual(summary.wakeClips,{total:0,wakes:0});
  assert.deepEqual(summary.lookalikeClips,{total:0,falseWakes:0});
  assert.deepEqual(summary.backgroundClips,{total:0,falseWakes:0});
  const mixed=safeDiagnosticSummary({result:'pass',
    systemStats:{memoryTotalBytes:8*1024**3,memoryAvailableBytes:0,memoryUsedBytes:4*1024**3,cpuUsagePercent:null}})!;
  assert.deepEqual(mixed.reportedSystemSnapshot,{
    memoryTotalMb:8192,memoryAvailableMb:null,memoryUsedMb:4096,cpuUsagePercent:null,
  });
});
