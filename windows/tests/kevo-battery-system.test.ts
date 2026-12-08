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
      'Battery is at 82 percent and charging.',
    );
    assert.equal(
      await getBatteryStatus({ getBattery: async () => ({ level: 0.05, charging: false }) }),
      'Battery is at 5 percent and not charging.',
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
