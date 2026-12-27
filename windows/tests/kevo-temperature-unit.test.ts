import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { temperatureUnitReply, useFahrenheit, storedTemperatureUnit } from '../src/workspace/jarvis/voice/kevo-temperature-unit';

describe('temperature unit by voice', () => {
  it('defaults from device language until the user says otherwise', () => {
    temperatureUnitReply('use my device language', 'en-US');
    assert.equal(storedTemperatureUnit(), null);
    assert.equal(useFahrenheit('en-US'), true);
    assert.equal(useFahrenheit('en-GB'), false);
    assert.match(temperatureUnitReply('what temperature unit are you using', 'en-GB')!, /Celsius.*device language/);
  });
  it('spoken choice wins over language and is queryable', () => {
    assert.match(temperatureUnitReply('use Fahrenheit', 'en-GB')!, /Fahrenheit from now on/);
    assert.equal(useFahrenheit('en-GB'), true);
    assert.match(temperatureUnitReply('which temperature unit do you use', 'en-GB')!, /You asked for Fahrenheit/);
    assert.match(temperatureUnitReply('please switch to centigrade', 'en-US')!, /Celsius from now on/);
    assert.equal(useFahrenheit('en-US'), false);
  });
  it('reset returns to language; unrelated phrases fall through', () => {
    assert.match(temperatureUnitReply('use my language', 'en-US')!, /Fahrenheit/);
    assert.equal(storedTemperatureUnit(), null);
    assert.equal(temperatureUnitReply('what is the weather', 'en-US'), null);
    assert.equal(temperatureUnitReply('convert 100 fahrenheit to celsius', 'en-US'), null);
    temperatureUnitReply('use Fahrenheit', 'en-GB', true);
    assert.equal(storedTemperatureUnit(), null, 'dry run stores nothing');
  });
});
