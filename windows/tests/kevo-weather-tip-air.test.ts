import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTip, formatTipReply } from '../src/workspace/jarvis/voice/kevo-tip';
import { formatWeatherReply, type WeatherResult } from '../src/workspace/jarvis/voice/kevo-weather';

describe('Kevo tip calculator', () => {
  it('calculates a standard tip', () => {
    const r = calculateTip(50, 15);
    assert.ok(r);
    assert.equal(r!.tip, 7.5);
    assert.equal(r!.total, 57.5);
    assert.match(formatTipReply(50, 15, r!), /7\.5/);
  });

  it('rejects bad input', () => {
    assert.equal(calculateTip(-5, 15), null);
    assert.equal(calculateTip(50, 150), null);
  });
});

describe('Kevo weather reply', () => {
  it('formats a successful result', () => {
    const result: WeatherResult = { location: 'London', current: '12 degrees, clear', forecast: 'Highs of 14, 15.' };
    const reply = formatWeatherReply(result);
    assert.match(reply, /London/);
    assert.match(reply, /12 degrees/);
    assert.match(reply, /sir\.$/);
  });

  it('returns the error when present', () => {
    const result: WeatherResult = { location: 'Nowhere', current: '', error: 'I could not find Nowhere, sir.' };
    assert.equal(formatWeatherReply(result), 'I could not find Nowhere, sir.');
  });
});
