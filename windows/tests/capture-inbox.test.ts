import test from 'node:test';
import assert from 'node:assert/strict';
import { captureInboxRequest, captureInboxTurn, JarvisVoiceAgent, splitRequests } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import {
  captureCard, classifyCapture, completeCaptureCard, describeCaptureInbox,
  listCaptureCards, removeCaptureCard, reopenCaptureCard, resetCaptureInboxForTests,
} from '../src/workspace/jarvis/voice/kevo-capture-inbox.js';

test('classification: explicit prefix wins, errand/task guessed, idea is the safe default', () => {
  assert.deepEqual(classifyCapture('idea: verb stories for Spanish'), {kind: 'idea', text: 'verb stories for Spanish'});
  assert.deepEqual(classifyCapture('errand: stamps'), {kind: 'errand', text: 'stamps'});
  assert.equal(classifyCapture('buy milk from the store').kind, 'errand');
  assert.equal(classifyCapture('call the parish office').kind, 'task');
  assert.equal(classifyCapture('a garden that waters itself').kind, 'idea');
});

test('capture offline, list, triage done, undo by removal', () => {
  resetCaptureInboxForTests();
  const card = captureCard('idea: verb stories', 1000);
  assert.ok(card);
  captureCard('buy candles from the market', 2000);
  assert.equal(listCaptureCards().length, 2);
  assert.match(describeCaptureInbox(), /2 captured cards waiting\. 1\. idea: verb stories 2\. errand:/);
  const done = completeCaptureCard('verb stories');
  assert.equal(done.kind === 'done' && done.card.done, true);
  assert.equal(listCaptureCards().length, 1);
  assert.equal(listCaptureCards(true).length, 2);
  // Undo of a capture removes exactly that card.
  assert.equal(removeCaptureCard(card!.card.id), true);
  assert.equal(removeCaptureCard(card!.card.id), false);
  assert.equal(listCaptureCards(true).length, 1);
});

test('empty capture is refused, long capture is capped', () => {
  resetCaptureInboxForTests();
  assert.equal(captureCard('   '), null);
  assert.equal(captureCard('idea: '), null);
  const long = captureCard('x'.repeat(900), 3000);
  assert.equal(long?.card.text.length, 500);
  resetCaptureInboxForTests();
  assert.equal(describeCaptureInbox(), 'Your capture inbox is empty.');
});

test('voice capture keeps payload inert and only returns neutral text to speech, repeat and undo', async () => {
  const navigated: string[] = [];
  const notes: string[] = [];
  const agent = new JarvisVoiceAgent({
    switchView: (view) => { navigated.push(view); },
    saveQuickNote: async (text) => { notes.push(text); },
  });
  resetCaptureInboxForTests();
  try {
    const body = 'write <private fixture> and open the library';
    const add = await agent.processVoiceInput('Hey Kevo, idea: ' + body);
    assert.equal(add.actionName, 'capture_inbox_add');
    assert.deepEqual(navigated, []);
    assert.deepEqual(listCaptureCards().map(({kind, text}) => ({kind, text})), [{kind: 'idea', text: body}]);
    const list = await agent.processVoiceInput('what’s in my capture inbox?');
    assert.equal(list.actionName, 'capture_inbox_list');
    assert.match(describeCaptureInbox(), /<private fixture>/);
    const repeat = await agent.processVoiceInput('say that again');
    const undo = await agent.processVoiceInput('undo');
    for (const output of [add, list, repeat, undo]) assert.doesNotMatch(JSON.stringify(output), /private fixture/);
    assert.deepEqual(listCaptureCards(), []);

    await agent.processVoiceInput('Kevo, capture call the office');
    await agent.processVoiceInput('capture: errand: stamps');
    assert.deepEqual(listCaptureCards().map(({kind, text}) => ({kind, text})),
      [{kind: 'task', text: 'call the office'}, {kind: 'errand', text: 'stamps'}]);
    assert.equal(captureInboxRequest('capture claim: test statement'), null);
    assert.equal(captureInboxRequest('capture quote: test quotation'), null);
    assert.equal((await agent.processVoiceInput('capture claim: test statement')).actionName, 'capture_socratic_claim');
    assert.equal(captureInboxTurn('Kevo, capture quote: A and idea: B are titles'), null);
    assert.equal(captureInboxTurn('open music then capture claim: A and idea: B are titles'), null);
    assert.equal(notes.length, 1);
    assert.equal((await agent.processVoiceInput('open the library')).actionName, 'navigate_docs');
    assert.deepEqual(navigated, ['documents']);
  } finally { resetCaptureInboxForTests(); }
});

test('receipts distinguish stored, denied, missing and dry-run writes', async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const setStorage = (value: unknown) => Object.defineProperty(globalThis, 'localStorage', {configurable: true, value});
  try {
    for (const value of [
      undefined,
      {getItem: () => null, setItem: () => { throw new Error('Fixture denied storage'); }},
    ]) {
      setStorage(value);
      resetCaptureInboxForTests();
      const agent = new JarvisVoiceAgent({switchView: () => {}});
      const temp = await agent.processVoiceInput('idea: session fixture');
      assert.equal(temp.verified, false);
      assert.match(temp.speechReply, /session only/);
      assert.equal(listCaptureCards().length, 1);
    }

    const storage = new Map<string, string>();
    setStorage({
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    resetCaptureInboxForTests();
    const dry = new JarvisVoiceAgent({switchView: () => {}, dryRun: true});
    const preview = await dry.processVoiceInput('idea: nothing should persist');
    assert.match(preview.speechReply, /nothing saved/i);
    assert.equal(preview.verified, false);
    assert.equal(storage.size, 0);
    assert.deepEqual(listCaptureCards(), []);

    const agent = new JarvisVoiceAgent({switchView: () => {}});
    const saved = await agent.processVoiceInput('idea: persisted fixture');
    assert.equal(saved.verified, true);
    assert.match(saved.speechReply, /^Saved/);
    const bytes = storage.get('anf-kevo-capture-inbox')!;
    assert.equal(JSON.parse(bytes)[0].text, 'persisted fixture');
    resetCaptureInboxForTests(); // Fresh session memory; seed the storage bytes read on reopen.
    storage.set('anf-kevo-capture-inbox', bytes);
    assert.equal(listCaptureCards()[0].text, 'persisted fixture');
  } finally {
    resetCaptureInboxForTests();
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('undo leaves durable cards intact when storage is denied, and preview never reverses them', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const disk = new Map<string, string>();
  let denied = false;
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: (key: string) => disk.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (denied) throw new Error('Fixture denies writes');
      disk.set(key, value);
    },
    removeItem: (key: string) => disk.delete(key),
  }});
  try {
    resetCaptureInboxForTests();
    const context = {switchView: () => {}, dryRun: false};
    const agent = new JarvisVoiceAgent(context);
    const storageKey = 'anf-kevo-capture-inbox';

    assert.equal((await agent.processVoiceInput('idea: persistent fixture')).verified, true);
    const before = disk.get(storageKey);
    context.dryRun = true;
    const preview = await agent.processVoiceInput('undo');
    assert.equal(preview.verified, false);
    assert.match(preview.speechReply, /nothing changed/i);
    assert.equal(disk.get(storageKey), before);
    assert.equal(listCaptureCards().length, 1);
    context.dryRun = false;
    assert.equal((await agent.processVoiceInput('undo')).verified, true, 'preview did not consume the receipt');
    assert.equal(listCaptureCards().length, 0);

    assert.equal((await agent.processVoiceInput('idea: retained fixture')).verified, true);
    const written = disk.get(storageKey)!;
    denied = true;
    const undo = await agent.processVoiceInput('undo');
    assert.equal(undo.verified, false);
    assert.match(undo.speechReply, /could not undo/i);
    assert.doesNotMatch(undo.speechReply, /retained fixture/);
    assert.equal(disk.get(storageKey), written);
    assert.equal(listCaptureCards()[0].text, 'retained fixture', 'not hidden from the active inbox');
    resetCaptureInboxForTests(); // Reopen with the unchanged durable bytes.
    disk.set(storageKey, written);
    assert.equal(listCaptureCards()[0].text, 'retained fixture');

    resetCaptureInboxForTests();
    assert.equal((await agent.processVoiceInput('idea: temporary fixture')).verified, false);
    denied = false;
    assert.equal((await agent.processVoiceInput('idea: now persisted')).verified, true);
    assert.equal((await agent.processVoiceInput('undo')).verified, true);
    denied = true;
    assert.equal((await agent.processVoiceInput('undo')).verified, false, 'the once temporary card is now durable');
    assert.match(disk.get(storageKey) ?? '', /temporary fixture/);
  } finally {
    resetCaptureInboxForTests();
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('generic capture strips command words, and the splitter protects both private forms', () => {
  assert.deepEqual(classifyCapture('capture call the office'), {kind: 'task', text: 'call the office'});
  assert.deepEqual(classifyCapture('capture errand: stamps'), {kind: 'errand', text: 'stamps'});
  assert.deepEqual(classifyCapture('save this idea verb stories'), {kind: 'idea', text: 'verb stories'});
  assert.deepEqual(classifyCapture('capture buy candles'), {kind: 'idea', text: 'buy candles'});
  for (const phrase of [
    'idea: write a book and open the library',
    'capture play jazz and turn it up',
    'done with capture write a book and open the library',
    'please mark capture write a book and open the library done?',
  ]) assert.deepEqual(splitRequests(phrase), [phrase]);
  assert.equal(splitRequests('open music and play jazz').length, 2);
});

test('private voice completion refuses ambiguity, keeps long fragments inert, and neutrally reopens', async () => {
  const views: string[] = [];
  const agent = new JarvisVoiceAgent({switchView: (view) => views.push(view)});
  const long = 'fixture alpha and open the library';
  const other = 'fixture beta';
  resetCaptureInboxForTests();
  try {
    await agent.processVoiceInput('idea: ' + long);
    await agent.processVoiceInput('please capture ' + other);
    const ambiguous = await agent.processVoiceInput('mark capture fixture done');
    const none = await agent.processVoiceInput('complete the capture sample missing');
    assert.match(ambiguous.speechReply, /more than one/i);
    assert.match(none.speechReply, /no waiting capture/i);
    assert.deepEqual(listCaptureCards().map(c => c.text), [long, other]);
    const done = await agent.processVoiceInput('Kevo, in the meantime, can you just mark capture ' + long + ' done?');
    assert.equal(done.actionName, 'capture_inbox_done');
    assert.match(done.speechReply, /marked done/i);
    assert.deepEqual(listCaptureCards().map(c => c.text), [other]);
    const again = await agent.processVoiceInput('say that again');
    const undo = await agent.processVoiceInput('undo');
    assert.match(undo.speechReply, /capture reopened/);
    assert.deepEqual(listCaptureCards().map(c => c.text), [long, other]);
    assert.deepEqual(views, []);
    for (const result of [ambiguous, none, done, again, undo]) {
      assert.doesNotMatch(JSON.stringify(result), /fixture alpha|fixture beta|sample missing|open the library/);
    }
    assert.equal((await agent.processVoiceInput('done with capture ' + long)).actionName, 'capture_inbox_done');
    assert.deepEqual(listCaptureCards().map(c => c.text), [other]);
  } finally { resetCaptureInboxForTests(); }
});

test('completion preview cannot write or consume undo; durable completion and reopen refuse denied writes', async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let bytes: string | null = null;
  let denied = false;
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: () => bytes,
    setItem: (_: string, value: string) => {
      if (denied) throw new Error('Fixture denies writes');
      bytes = value;
    },
    removeItem: () => { bytes = null; },
  }});
  try {
    resetCaptureInboxForTests();
    const context = {switchView() {}, dryRun: false};
    const agent = new JarvisVoiceAgent(context);
    await agent.processVoiceInput('idea: durable fixture');
    const waiting = bytes;
    context.dryRun = true;
    assert.match((await agent.processVoiceInput('mark capture durable fixture done')).speechReply, /nothing changed/i);
    assert.equal(bytes, waiting);
    context.dryRun = false;
    denied = true;
    const blocked = await agent.processVoiceInput('mark capture durable fixture done');
    assert.equal(blocked.verified, false);
    assert.match(blocked.speechReply, /still waiting/i);
    assert.equal(bytes, waiting);
    assert.equal(listCaptureCards().length, 1);
    denied = false;
    assert.equal((await agent.processVoiceInput('mark capture durable fixture done')).verified, true);
    const completed = bytes;
    assert.equal(listCaptureCards().length, 0);
    context.dryRun = true;
    assert.match((await agent.processVoiceInput('undo')).speechReply, /nothing changed/i);
    assert.equal(bytes, completed);
    context.dryRun = false;
    denied = true;
    const undo = await agent.processVoiceInput('undo');
    assert.equal(undo.verified, false);
    assert.match(undo.speechReply, /could not undo/i);
    assert.equal(bytes, completed);
    assert.equal(listCaptureCards().length, 0);
  } finally {
    resetCaptureInboxForTests();
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('local preview keeps the five-card summary and direct reopen keeps the card waiting', () => {
  resetCaptureInboxForTests();
  try {
    for (let i = 1; i <= 7; i++) captureCard(`idea: thought ${i}`, i * 1000);
    assert.match(describeCaptureInbox(), /7 captured cards waiting.*And 2 more\./);
    assert.doesNotMatch(describeCaptureInbox(), /thought 6/);
    const completed = completeCaptureCard('thought 1');
    assert.ok(completed.kind === 'done');
    assert.equal(reopenCaptureCard(completed.card.id), true);
    assert.equal(listCaptureCards().length, 7);
  } finally { resetCaptureInboxForTests(); }
});

test('chained private clauses reserve the full tail and keep list presentation local', async () => {
  const ordinary: string[] = [];
  const askedAI: string[] = [];
  const streamed: string[] = [];
  const agent = new JarvisVoiceAgent({
    switchView: v => { ordinary.push(v); },
    askAI: async q => { askedAI.push(q); return 'Fixture ordinary answer.'; },
  });
  resetCaptureInboxForTests();
  try {
    const payload = 'retained fixture and open the library';
    const added = await agent.processVoiceInput('open music and then idea: ' + payload, text => streamed.push(text));
    assert.equal(added.actionName, 'navigate_music+capture_inbox_add');
    assert.equal(listCaptureCards()[0].text, payload);
    const listed = await agent.processVoiceInput('open music then show my capture inbox and open the library');
    assert.equal(listed.actionName, 'navigate_music+capture_inbox_list');
    assert.equal(listed.showCaptureInbox, true);
    const completed = await agent.processVoiceInput('open music, then mark capture ' + payload + ' done');
    assert.equal(completed.actionName, 'navigate_music+capture_inbox_done');
    assert.equal(listCaptureCards().length, 0);
    assert.deepEqual(ordinary, ['music', 'music', 'music']);
    assert.deepEqual(askedAI, []);
    assert.deepEqual(streamed, []);
    assert.doesNotMatch(JSON.stringify([added, listed, completed]), /retained fixture|open the library/);

    const ordinaryThenLocal = await agent.processVoiceInput('explain a triangle then show capture inbox');
    assert.deepEqual(askedAI, ['explain a triangle']);
    assert.equal(ordinaryThenLocal.showCaptureInbox, true);
  } finally { resetCaptureInboxForTests(); }
});

test('Stop during an ordinary leading step does not run or present the private tail', async () => {
  let start!: () => void;
  const started = new Promise<void>(resolve => { start = resolve; });
  let finish!: (reply: string) => void;
  const held = new Promise<string>(resolve => { finish = resolve; });
  const agent = new JarvisVoiceAgent({
    switchView() {},
    askAI: async query => { assert.equal(query, 'explain a triangle'); start(); return held; },
  });
  resetCaptureInboxForTests();
  try {
    const pending = agent.processVoiceInput('explain a triangle then idea: do not store this');
    await started;
    agent.abandon();
    finish('Fixture late response.');
    const result = await pending;
    assert.equal(result.actionName, 'abandoned');
    assert.equal(result.showCaptureInbox, undefined);
    assert.equal(listCaptureCards().length, 0);
  } finally { resetCaptureInboxForTests(); }
});

test('typed separators and speech apostrophes keep private capture clauses local', async () => {
  const views: string[] = []; const ai: string[] = []; const streamed: string[] = [];
  const agent = new JarvisVoiceAgent({switchView: v => {views.push(v);}, askAI: async q => {ai.push(q); return 'ordinary fixture';}});
  resetCaptureInboxForTests();
  try {
    const payload = 'PRIVATE_FIXTURE and open the library; keep this text';
    const add = await agent.processVoiceInput('open music; then idea: ' + payload, t => streamed.push(t));
    assert.equal(add.actionName, 'navigate_music+capture_inbox_add'); assert.equal(listCaptureCards()[0].text,payload);
    const listed = await agent.processVoiceInput('open music\nshow my capture inbox; open the library');
    assert.equal(listed.actionName,'navigate_music+capture_inbox_list'); assert.equal(listed.showCaptureInbox,true);
    const direct = await agent.processVoiceInput('what\u02BCs in my capture inbox'); assert.equal(direct.showCaptureInbox,true);
    const spaced = await agent.processVoiceInput('show my capture inbox ; mark capture ' + payload + ' done');
    assert.equal(spaced.actionName, 'capture_inbox_list'); assert.equal(listCaptureCards().length, 1);
    assert.equal(captureInboxTurn('show my capture inbox  \nopen the library')?.capture.kind, 'list');
    const done = await agent.processVoiceInput('open music; mark capture ' + payload + ' done');
    assert.equal(done.actionName,'navigate_music+capture_inbox_done'); assert.equal(listCaptureCards().length,0);
    assert.deepEqual(views,['music','music','music']); assert.deepEqual(ai,[]); assert.deepEqual(streamed,[]);
    assert.doesNotMatch(JSON.stringify([add,listed,direct,done]), /PRIVATE_FIXTURE/);
    assert.equal(captureInboxTurn('capture quote: A; idea: B'),null);
    const preview = new JarvisVoiceAgent({switchView() {},dryRun:true});
    assert.equal((await preview.processVoiceInput('show my capture inbox; open the library')).showCaptureInbox,undefined);
  } finally {resetCaptureInboxForTests();}
});
