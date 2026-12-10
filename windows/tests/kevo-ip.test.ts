import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isIpRequest, fetchPublicIp } from '../src/workspace/jarvis/voice/kevo-ip';

describe('Kevo public IP', () => {
  it('detects IP requests', () => {
    assert.equal(isIpRequest('what is my ip'), true);
    assert.equal(isIpRequest("what's my public ip address"), true);
    assert.equal(isIpRequest('show me my ip'), true);
    assert.equal(isIpRequest('what is the weather'), false);
  });

  it('fetches IP from ipify', async () => {
    const sent: string[] = [];
    const ip = await fetchPublicIp(async (url) => {
      sent.push(url);
      return { ok: true, status: 200, json: async () => ({ ip: '203.0.113.42' }) };
    });
    assert.equal(ip, '203.0.113.42');
    assert.equal(new URL(sent[0]).hostname, 'api.ipify.org');
    await assert.rejects(fetchPublicIp(async () => ({ ok: false, status: 500, json: async () => ({}) })), /answered 500/);
  });
});
