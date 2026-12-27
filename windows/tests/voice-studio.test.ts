import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SERVICE_TRUTH, addHistory, applyPronunciations, buildSrt, chunkScript,
  designBrief, estimateScript, extractImportText, filterVoices, jobPacket,
  licenceReceipt, loadFavourites, loadHistory, toggleFavourite,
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
