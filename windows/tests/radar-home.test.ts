import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wrapCardText } from '../src/workspace/radar-core';
import { QUOTES } from '../src/workspace/jarvis/voice/kevo-quote';
import {
  parseHiddenCards, toggleHiddenCard, aiFeaturesEnabled,
  NARRATION_PRESETS, narrationPreset, pickHqVoice,
} from '../src/workspace/radar-core';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('competitor radar: home, quote, narration, AI toggle', () => {
  it('home-feed Remove / Not interested state round-trips and restores', () => {
    assert.deepEqual(parseHiddenCards(null), []);
    assert.deepEqual(parseHiddenCards('not json'), []);
    assert.deepEqual(parseHiddenCards('["reading","reading",42]'), ['reading']);
    let hidden = toggleHiddenCard([], 'reading', true);
    hidden = toggleHiddenCard(hidden, 'quote', true);
    assert.deepEqual(hidden, ['reading', 'quote']);
    assert.deepEqual(toggleHiddenCard(hidden, 'reading', false), ['quote']);
    const dash = read('../src/workspace/dashboard.ts');
    for (const needle of ['Not interested', "'Remove'", 'Show hidden home cards', 'Share quote card', 'FEED_HIDDEN_KEY']) {
      assert.ok(dash.includes(needle), needle);
    }
  });

  it('every daily quote fits the share-card title without truncation', () => {
    for (const q of QUOTES) {
      const lines = wrapCardText(q.text, 24, 6);
      assert.equal(lines.join(' ').replace(/…$/, ''), q.text.replace(/\s+/g, ' '), q.text);
    }
  });

  it('narration HQ presets are named, bounded and pick an HQ voice', () => {
    assert.ok(NARRATION_PRESETS.length >= 4);
    for (const p of NARRATION_PRESETS) {
      assert.ok(p.rate >= 0.5 && p.rate <= 2.5, p.id);
      assert.ok(p.pitch >= 0.5 && p.pitch <= 1.5, p.id);
    }
    assert.equal(narrationPreset('studio')?.preferHqVoice, true);
    assert.equal(narrationPreset('missing'), null);
    const voices = [
      { name: 'Plain Voice', localService: true },
      { name: 'Aria Neural', localService: false },
    ];
    assert.equal(pickHqVoice(voices)?.name, 'Aria Neural');
    assert.equal(pickHqVoice([{ name: 'Plain', localService: true }])?.name, 'Plain');
    assert.equal(pickHqVoice([]), null);
    const speech = read('../src/workspace/speech-player.ts');
    assert.match(speech, /Narration preset/);
    assert.match(speech, /anf-reader-preset/);
  });

  it('AI-features toggle defaults on and gates workspace AI entry points', () => {
    assert.equal(aiFeaturesEnabled(null), true);
    assert.equal(aiFeaturesEnabled('on'), true);
    assert.equal(aiFeaturesEnabled('off'), false);
    const settings = read('../src/settings/main.ts');
    assert.match(settings, /AI features/);
    assert.match(settings, /AI_FEATURES_KEY/);
    const main = read('../src/workspace/main.ts');
    assert.match(main, /aiFeaturesOn\(\)/);
    assert.match(main, /Nothing was sent to a model/);
  });
});
