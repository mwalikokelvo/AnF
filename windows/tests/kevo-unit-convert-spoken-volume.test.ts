import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseConversionRequest, convertUnits, spokenNumber } from '../src/workspace/jarvis/voice/kevo-unit-convert';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

describe('unit conversion: spelled-out amounts (Kelvin approved, Dec 13, 2026)', () => {
  it('reads number words', () => {
    assert.equal(spokenNumber('five'), 5);
    assert.equal(spokenNumber('twenty five'), 25);
    assert.equal(spokenNumber('twenty-five'), 25);
    assert.equal(spokenNumber('a hundred'), 100);
    assert.equal(spokenNumber('two hundred and five'), 205);
    assert.equal(spokenNumber('three thousand'), 3000);
    assert.equal(spokenNumber('a'), 1);
    assert.equal(spokenNumber('half a'), 0.5);
    assert.equal(spokenNumber('minus forty'), -40);
    assert.equal(spokenNumber('5.5'), 5.5);
    assert.ok(Number.isNaN(spokenNumber('apples')));
  });

  it('converts spoken amounts', () => {
    assert.equal(parseConversionRequest('five km to miles')?.value, 3.107);
    assert.equal(parseConversionRequest('convert five km to miles')?.value, 3.107);
    assert.equal(parseConversionRequest('twenty five pounds in kilos')?.value, 11.34);
    assert.equal(parseConversionRequest('a hundred fahrenheit in celsius')?.value, 37.78);
    assert.equal(parseConversionRequest('how many feet are in three metres')?.value, 9.843);
    assert.equal(parseConversionRequest('convert minus forty celsius to fahrenheit')?.value, -40);
  });
});

describe('unit conversion: volume (US measures)', () => {
  it('converts volume units', () => {
    assert.equal(convertUnits(1, 'litre', 'cups').value, 4.227);
    assert.equal(convertUnits(1, 'gallon', 'litres').value, 3.785);
    assert.equal(convertUnits(1, 'pint', 'cups').value, 2);
    assert.equal(convertUnits(1, 'quart', 'pints').value, 2);
    assert.equal(convertUnits(3, 'tablespoons', 'teaspoons').value, 9);
    assert.equal(convertUnits(8, 'fluid ounces', 'cups').value, 1);
    assert.equal(convertUnits(500, 'millilitres', 'ml').value, 500);
    assert.equal(convertUnits(2, 'cups', 'ml').value, 473.176);
  });

  it('hears volume by voice, including "half a litre in cups"', () => {
    assert.equal(parseConversionRequest('half a litre in cups')?.value, 2.113);
    assert.equal(parseConversionRequest('how many cups in 1 litre')?.value, 4.227);
    assert.equal(parseConversionRequest('convert 2 cups to ml')?.value, 473.176);
    assert.equal(parseConversionRequest('8 fl oz in ml')?.value, 236.588);
  });

  it('keeps plain ounces as weight and does not mix volume with weight or length', () => {
    assert.equal(convertUnits(1, 'ounces', 'grams').value, 28.35);
    assert.equal(convertUnits(1, 'litres', 'kg').ok, false);
    assert.equal(convertUnits(1, 'cups', 'metres').ok, false);
  });
});

describe('unit conversion: currency still falls through', () => {
  it('leaves money for the currency handler', async () => {
    for (const q of ['convert 100 dollars to euros', 'convert five dollars to euros', 'twenty five pounds to euros', 'how many euros in a hundred dollars']) {
      assert.equal(parseConversionRequest(q), null, q);
    }
    const agent = new JarvisVoiceAgent({ switchView: () => {}, onlineLookupsEnabled: () => false } as any);
    const res = await agent.processVoiceInput('convert 100 dollars to euros');
    assert.equal(res.actionName, 'convert_currency');
    const spoken = await agent.processVoiceInput('five km to miles');
    assert.equal(spoken.actionName, 'convert_units');
    assert.match(spoken.speechReply, /5 km is 3.107 miles/);
  });
});
