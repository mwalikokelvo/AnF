import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isBatteryRequest,
  isSystemStatusRequest,
  getBatteryStatus,
  getSystemStatus,
  formatUptime,
  formatGb,
} from '../src/workspace/jarvis/voice/kevo-battery';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('Kevo battery / system status', () => {
  it('detects battery requests and rejects lookalikes', () => {
    assert.equal(isBatteryRequest('how much battery'), true);
    assert.equal(isBatteryRequest('how much battery is left'), true);
    assert.equal(isBatteryRequest("what's the battery level"), true);
    assert.equal(isBatteryRequest('battery'), true);
    assert.equal(isBatteryRequest('battery status'), true);
    assert.equal(isBatteryRequest('how much battery does my phone have'), false);
    assert.equal(isBatteryRequest('charge my battery'), false);
    assert.equal(isBatteryRequest('play music'), false);
    for (const said of ['how much battery time do i have left', 'how long will my battery last', 'how much time is left on my battery', 'is my laptop charging', 'is the computer plugged in', 'how long until my battery is fully charged', 'battery remaining time']) assert.equal(isBatteryRequest(said), true, said);
    for (const said of ['how long will my phone battery last','is my car charging','is the battery charging on my phone','how long does a tesla battery last','what is battery chemistry','charge my laptop','is it plugged in']) assert.equal(isBatteryRequest(said),false,said);
  });

  it('detects system-status requests', () => {
    assert.equal(isSystemStatusRequest('system status'), true);
    assert.equal(isSystemStatusRequest('how much free space'), true);
    assert.equal(isSystemStatusRequest('how much storage is free'), true);
    assert.equal(isSystemStatusRequest('how much memory do i have'), true);
    assert.equal(isSystemStatusRequest("how's my computer doing"), true);
    assert.equal(isSystemStatusRequest('system settings'), false);
  });

  it('reports a real battery reading (charging and not)', async () => {
    assert.equal(
      await getBatteryStatus({ getBattery: async () => ({ level: 0.82, charging: true }) }),
      'Battery is at 82 percent and charging. The browser does not have a time to full charge estimate.',
    );
    assert.equal(
      await getBatteryStatus({ getBattery: async () => ({ level: 0.05, charging: false }) }),
      'Battery is at 5 percent and not charging. The browser does not have a remaining battery time estimate.',
    );
  });

  it('says battery is not available when the platform exposes nothing', async () => {
    assert.equal(await getBatteryStatus({}), 'Battery status is not available on this device.');
    assert.equal(
      await getBatteryStatus({ getBattery: async () => null }),
      'Battery status is not available on this device.',
    );
  });

  it('says it could not read the battery when the API throws', async () => {
    assert.equal(
      await getBatteryStatus({
        getBattery: async () => {
          throw new Error('denied');
        },
      }),
      'I could not read the battery status.',
    );
  });

  it('prefers exact native snapshot, authoritative no-battery, unknown, AC and 0 percent', async () => {
    let webReads = 0;
    const snapshot = { batteryPresent: true, levelPercent: 70, onAc: false, charging: false, remainingSeconds: 8100 };
    const web = async () => { webReads++; return {level:1, charging:true, chargingTime:0, dischargingTime:Infinity}; };
    const say = (patch: Partial<{ batteryPresent:boolean|null; levelPercent:number|null; onAc:boolean|null; charging:boolean|null; remainingSeconds:number|null }>) => getBatteryStatus({nativeBattery:async()=>({...snapshot,...patch}), getBattery:web});
    assert.equal(await say({}), 'Battery is at 70 percent; on battery power. Windows estimates about 2 hours 15 minutes remaining.');
    assert.match(await say({onAc:true, charging:true}), /plugged in and charging.*does not provide time to full charge/);
    assert.match(await say({onAc:true, charging:false}), /plugged in, not charging.*does not have a remaining battery time estimate/);
    assert.equal(await say({batteryPresent:false}), 'Windows reports no system battery.');
    assert.match(await say({batteryPresent:null, levelPercent:null, onAc:null, charging:null, remainingSeconds:null}), /Battery level is not available; power source is unknown/);
    assert.match(await say({levelPercent:0, remainingSeconds:0}), /0 percent.*less than a minute remaining/);
    assert.match(await say({levelPercent:70, remainingSeconds:0}), /does not have a remaining battery time estimate/);
    assert.match(await say({onAc:false,charging:true}), /inconsistent power and charging status/);
    assert.match(await say({onAc:true,charging:false,levelPercent:100}), /battery is full/);
    assert.doesNotMatch(await say({remainingSeconds:0xffffffff}), /4294967295|0 seconds/);
    assert.equal(await getBatteryStatus({nativeBattery:async()=>{throw Error('synthetic');},getBattery:web}), 'I could not read the battery status.');
    assert.equal(webReads,0);
    assert.match(await getBatteryStatus({nativeBattery:async()=>null,getBattery:web}), /cannot distinguish a full battery from unavailable/);
    assert.equal(webReads,1);
  });
  it('labels actual Web Battery times and unavailable/ambiguous defaults honestly', async()=>{
    const say = (level:number, charging:boolean, chargingTime:number, dischargingTime:number) => getBatteryStatus({getBattery:async()=>({level,charging,chargingTime,dischargingTime})});
    assert.match(await say(.7,false,Infinity,8100), /The browser estimates about 2 hours 15 minutes remaining/);
    assert.match(await say(.6,true,1800,Infinity), /The browser estimates about 30 minutes until fully charged/);
    assert.match(await say(.6,true,0,Infinity), /does not have a time to full charge estimate/);
    assert.match(await say(0,false,Infinity,0), /0 percent.*does not have a remaining battery time estimate/);
    assert.match(await say(.7,false,Infinity,Infinity), /does not have a remaining battery time estimate/);
    assert.match(await say(1,true,0,Infinity), /cannot distinguish/);
    assert.equal(await say(NaN,false,Infinity,Infinity), 'Battery status is not available on this device.');
    assert.equal(await say(1.2,false,Infinity,Infinity), 'Battery status is not available on this device.');
  });
  it('formats uptime and gigabytes', () => {
    assert.equal(formatUptime(0), '0 seconds');
    assert.equal(formatUptime(45_000), '45 seconds');
    assert.equal(formatUptime(2 * 3_600_000 + 15 * 60_000), '2 hours 15 minutes');
    assert.equal(formatUptime(3_600_000), '1 hour');
    assert.equal(formatGb(4_200_000_000), '4.2 gigabytes');
  });

  it('builds a system status from real exposed values only', async () => {
    const spoken = await getSystemStatus({
      getBattery: async () => ({ level: 0.55, charging: false }),
      storageEstimate: async () => ({ quota: 10_000_000_000, usage: 5_800_000_000 }),
      deviceMemory: 8,
      sessionStartedAtMs: 0,
      nowMs: () => 90 * 60_000,
    });
    assert.match(spoken, /Battery is at 55 percent and not charging\./);
    assert.match(spoken, /About 4\.2 gigabytes of storage free for AnF\./);
    assert.match(spoken, /About 8 gigabytes of memory\./);
    assert.match(spoken, /AnF has been open for 1 hour 30 minutes\./);
  });

  it('never invents numbers: missing values are omitted, battery is honest', async () => {
    const spoken = await getSystemStatus({
      sessionStartedAtMs: 0,
      nowMs: () => 30_000,
    });
    assert.match(spoken, /Battery status is not available on this device\./);
    assert.doesNotMatch(spoken, /gigabytes/);
    assert.match(spoken, /AnF has been open for 30 seconds\./);
  });

  it('answers through the dispatcher', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    const battery = await agent.processVoiceInput('how much battery');
    assert.equal(battery.handled, true);
    assert.equal(battery.actionName, 'battery_status');
    assert.match(battery.speechReply, /Battery status is not available on this device\./);
    const status = await agent.processVoiceInput('system status');
    assert.equal(status.handled, true);
    assert.equal(status.actionName, 'system_status');
    assert.match(status.speechReply, /Battery status is not available on this device\./);
  });

  it('uses the same actual voice/action dispatcher with a browser battery estimate', async () => {
    const old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', {configurable:true,value:{ getBattery: async()=>({level:.7,charging:false,chargingTime:Infinity,dischargingTime:8100}) }});
    try {
      const agent = new JarvisVoiceAgent({switchView:()=>{}});
      const reply = await agent.processVoiceInput('how much battery time do I have left?');
      assert.equal(reply.actionName,'battery_status'); assert.match(reply.speechReply, /2 hours 15 minutes remaining/);
      const action = await executeKevoAction('battery_status',{},{} as any); assert.equal(action.actionName,'battery_status'); assert.match(action.speechReply,/2 hours 15 minutes remaining/);
    } finally { if(old) Object.defineProperty(globalThis,'navigator',old); else delete (globalThis as any).navigator; }
  });

  it('answers through KEVO_ACTIONS', async () => {
    assert.ok(getActionByName('battery_status'));
    assert.ok(getActionByName('system_status'));
    const battery = await executeKevoAction('battery_status', {}, {} as any);
    assert.equal(battery.handled, true);
    assert.equal(battery.actionName, 'battery_status');
    const status = await executeKevoAction('system_status', {}, {} as any);
    assert.equal(status.handled, true);
    assert.equal(status.actionName, 'system_status');
  });
});
