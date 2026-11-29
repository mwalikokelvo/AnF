import { describe, it } from 'node:test';
import assert from 'node:assert';
import { getWeather, formatWeather } from '../src/workspace/jarvis/voice/kevo-weather';
import { setAlarm, listAlarms, formatAlarms } from '../src/workspace/jarvis/voice/kevo-alarm';
import { addHabit, checkHabit, listHabits, formatHabits } from '../src/workspace/jarvis/voice/kevo-habits';

describe('Kevo weather alarm habits', () => {
  it('formats weather', async () => {
    const w = await getWeather('Berlin');
    const text = formatWeather(w, 'Berlin');
    assert.match(text, /degrees/);
    assert.match(text, /Berlin/);
  });

  it('sets and lists alarms', () => {
    const a = setAlarm('07:30', 'Wake up');
    assert.equal(a.time, '07:30');
    const list = listAlarms();
    assert.ok(list.some(x => x.id === a.id));
    const spoken = formatAlarms(list);
    assert.match(spoken, /07:30/);
  });

  it('adds and checks habits', () => {
    const h = addHabit('Read');
    assert.equal(h.name, 'Read');
    const reply = checkHabit('Read');
    assert.match(reply, /streak is now 1/);
    const list = listHabits();
    assert.ok(list.some(x => x.name === 'Read'));
    assert.match(formatHabits(list), /Read/);
  });
});
