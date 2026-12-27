import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVICE_TRUTH, addHistory, applyPronunciations, buildSrt, chunkScript,
  designBrief, estimateScript, extractImportText, filterVoices, jobPacket,
  licenceReceipt, loadFavourites, loadHistory, playbackStep,
  resolveLocalVoice, snapshotQueue, toggleFavourite,
  validateCloneSample, voiceLanguages,
} from '../../shared/domain/voice-studio';

describe('voice studio chunking', () => {
  it('chunks long scripts under the cap at sentence boundaries', () => {
    const text = Array.from({length: 40}, (_, i) => `Sentence number ${i} is here to be read aloud.`).join(' ');
    const chunks = chunkScript(text, 200);
    assert.ok(chunks.length > 3);
    assert.ok(chunks.every((c) => c.text.length <= 200));
    assert.equal(chunks[0].index, 0);
  });

  it('honours pause tags and dialogue speakers', () => {
    const chunks = chunkScript('Ana: Hola, ¿qué tal? [break 2s]\nBen: Muy bien, gracias.');
    assert.equal(chunks[0].speaker, 'Ana');
    assert.equal(chunks[0].pauseAfterMs, 2000);
    assert.equal(chunks[1].speaker, 'Ben');
    assert.ok(!chunks.some((c) => c.text.includes('[break')));
  });

  it('a single huge sentence still respects the cap', () => {
    const chunks = chunkScript('word '.repeat(500), 200);
    assert.ok(chunks.length >= 12);
    assert.ok(chunks.every((c) => c.text.length <= 200));
  });

  it('empty script makes no chunks', () => {
    assert.deepEqual(chunkScript('  \n '), []);
  });
});

describe('voice studio estimates and truth', () => {
  it('estimates minutes, cloud chunks and credits', () => {
    const est = estimateScript('x'.repeat(4500), 1);
    assert.equal(est.chunksAt2000, 3);
    assert.equal(est.chunksAt1000, 5);
    assert.equal(est.lovevoiceCredits, 4500);
    assert.deepEqual(est.naturalReaderCredits, [4500, 90000]);
  });

  it('truth table names the misleading claims, not the reel copy', () => {
    assert.equal(SERVICE_TRUTH.length, 3);
    assert.equal(SERVICE_TRUTH.find((s) => s.name === 'Lovevoice')?.verdict, 'misleading');
    assert.ok(SERVICE_TRUTH.every((s) => s.limits.length > 40));
  });

  it('pronunciation respellings apply whole-word only', () => {
    assert.equal(applyPronunciations('Meinrad and Meinrads', 'Meinrad = mine-rad'), 'mine-rad and Meinrads');
  });
});

describe('voice library', () => {
  const voices = [
    {name: 'Zira', lang: 'en-US', localService: true},
    {name: 'Lucia', lang: 'es-ES', localService: true},
    {name: 'Paulina', lang: 'es-MX', localService: false},
    {name: 'George', lang: 'en-GB', localService: true, default: true},
  ];
  it('filters by language (Spanish slice) and local-only', () => {
    assert.deepEqual(filterVoices(voices, {lang: 'es'}).map((v) => v.name), ['Lucia', 'Paulina']);
    assert.deepEqual(filterVoices(voices, {lang: 'es', localOnly: true}).map((v) => v.name), ['Lucia']);
  });
  it('searches and puts favourites first', () => {
    assert.equal(filterVoices(voices, {query: 'luc'})[0].name, 'Lucia');
    assert.equal(filterVoices(voices, {favourites: ['Zira']})[0].name, 'Zira');
  });
  it('lists languages once', () => {
    assert.deepEqual(voiceLanguages(voices), ['en', 'es']);
  });
});

describe('local-only synthesis (nothing-uploaded promise)', () => {
  const voices = [
    {name: 'Zira', lang: 'en-US', localService: true},
    {name: 'Paulina', lang: 'es-MX', localService: false},
    {name: 'George', lang: 'en-GB', localService: true, default: true},
    {name: 'Mystery', lang: 'en-US'},
  ];
  it('a selected network voice is refused, never spoken or swapped', () => {
    const r = resolveLocalVoice(voices, 'Paulina');
    assert.equal(r.voice, undefined);
    assert.match(r.error ?? '', /network voice/);
    assert.match(r.error ?? '', /never used here/);
  });
  it('a selected voice of unknown locality is refused', () => {
    assert.equal(resolveLocalVoice(voices, 'Mystery').voice, undefined);
  });
  it('a stale selection is refused with no silent fallback', () => {
    const r = resolveLocalVoice(voices, 'Gone');
    assert.equal(r.voice, undefined);
    assert.match(r.error ?? '', /not available/);
  });
  it('a selected on-device voice resolves to itself', () => {
    assert.equal(resolveLocalVoice(voices, 'Zira').voice?.name, 'Zira');
  });
  it('no selection picks a known on-device voice, local default first', () => {
    assert.equal(resolveLocalVoice(voices, '').voice?.name, 'George');
    // A network default is never the fallback.
    const netDefault = [
      {name: 'Cloud', lang: 'en-US', localService: false, default: true},
      {name: 'Local', lang: 'en-US', localService: true},
    ];
    assert.equal(resolveLocalVoice(netDefault, '').voice?.name, 'Local');
  });
  it('no on-device voice at all means nothing is spoken', () => {
    const r = resolveLocalVoice([{name: 'Cloud', lang: 'en', localService: false, default: true}], '');
    assert.equal(r.voice, undefined);
    assert.match(r.error ?? '', /nothing was spoken/);
    assert.equal(resolveLocalVoice([], '').voice, undefined);
  });
});

describe('truthful playback queue', () => {
  it('an utterance error stops the queue instead of advancing to Finished', () => {
    assert.deepEqual(playbackStep(0, 3, 'error'), {action: 'stopped-error', index: 0});
    assert.deepEqual(playbackStep(2, 3, 'error'), {action: 'stopped-error', index: 2});
  });
  it('only a clean end advances, and Finished needs the last clean end', () => {
    assert.deepEqual(playbackStep(0, 3, 'ended'), {action: 'next', index: 1});
    assert.deepEqual(playbackStep(2, 3, 'ended'), {action: 'finished'});
    assert.deepEqual(playbackStep(0, 1, 'ended'), {action: 'finished'});
  });
  it('the approved queue snapshot cannot be substituted mid-run', () => {
    const chunks = chunkScript('Ana: first line. [break 1s]\nBen: second line.');
    const queue = snapshotQueue(chunks);
    chunks[0].text = 'substituted';
    chunks.push({index: 99, text: 'injected', speaker: null, pauseAfterMs: 0});
    assert.equal(queue.length, 2);
    assert.match(queue[0].text, /first line/);
    assert.ok(Object.isFrozen(queue));
    assert.ok(Object.isFrozen(queue[0]));
  });
});

describe('import, clone gate, packets', () => {
  it('imports txt/md/srt and refuses pdf honestly', () => {
    assert.equal(extractImportText('a.md', '# Title\n**bold** line').text, 'Title\nbold line');
    assert.equal(extractImportText('a.srt', '1\n00:00:01,000 --> 00:00:02,000\nHola mundo\n').text, 'Hola mundo');
    assert.equal(extractImportText('a.html', '<p>Hello</p><script>alert(1)</script\t\n bar><style>.x{}</style\t><p>world</p>').text, 'Hello world');
    assert.match(extractImportText('a.pdf', 'x').error ?? '', /not built here/);
  });

  it('clone gate blocks without consent or own-voice, passes clean', () => {
    assert.equal(validateCloneSample({seconds: 10, consent: false, ownVoice: true, language: 'en'}).ok, false);
    assert.equal(validateCloneSample({seconds: 10, consent: true, ownVoice: false, language: 'en'}).ok, false);
    assert.equal(validateCloneSample({seconds: 2, consent: true, ownVoice: true, language: 'en'}).ok, false);
    assert.equal(validateCloneSample({seconds: 12, consent: true, ownVoice: true, language: 'en-US'}).ok, true);
  });

  it('packets say no engine ran; receipt labels stock vs clone', () => {
    assert.match(jobPacket('dub', {details: 'EN to ES'}), /No engine ran/);
    assert.match(designBrief({tone: 'warm', language: 'es', script: 'Hola'}), /no real person/);
    assert.match(licenceReceipt({title: 't', voiceName: 'Zira', source: 'device', characters: 5, dateIso: '2026-12-27'}),
      /not a voice pack/);
    assert.match(licenceReceipt({title: 't', voiceName: 'own', source: 'clone', characters: 5, dateIso: '2026-12-27'}),
      /consent recorded/);
  });

  it('SRT timing advances with pauses', () => {
    const srt = buildSrt(chunkScript('One two three four five. [break 2s] Six seven.'), 1);
    assert.match(srt, /00:00:00,000 -->/);
    assert.ok(srt.includes('Six seven.'));
    const secondStart = srt.split('\n\n')[1].split('\n')[1];
    assert.ok(secondStart.startsWith('00:00:04'), secondStart);
  });
});

describe('history and favourites persist locally', () => {
  function memStorage() {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, v); },
    };
  }
  it('history caps and reloads; favourites toggle', () => {
    const s = memStorage();
    addHistory(s, {title: 'Lesson', characters: 100, voice: 'Lucia', at: '2026-12-27T00:00:00Z'});
    assert.equal(loadHistory(s)[0].title, 'Lesson');
    toggleFavourite(s, 'Lucia');
    assert.deepEqual(loadFavourites(s), ['Lucia']);
    toggleFavourite(s, 'Lucia');
    assert.deepEqual(loadFavourites(s), []);
  });
  it('corrupt storage reads as empty, never throws', () => {
    const s = {getItem: () => '{broken', setItem: () => {}};
    assert.deepEqual(loadHistory(s), []);
    assert.deepEqual(loadFavourites(s), []);
  });
});
