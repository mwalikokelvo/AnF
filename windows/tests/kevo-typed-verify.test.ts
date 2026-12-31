/**
 * Typed-text verification (Dec 25, 2026). Field lesson from a phone
 * voice agent test: dictation typed a greeting twice, repeated a
 * shopping list, and glued a retry onto a half-typed address, then
 * acted on the garble. AnF checks what landed against what was meant,
 * refuses a self-doubled dictated argument before anything is saved,
 * and refuses a mangled host instead of opening the wrong site.
 * Synthetic strings only; device behaviour stays UNVERIFIED.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  guardKevoActionCall, kevoMangledHost, kevoSelfRepeatVerdict, kevoTypedTextVerdict,
} from '../src/workspace/jarvis/voice/kevo-action-guard';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';
import { memoryClipboardAdapter, setClipboardAdapter } from '../src/workspace/jarvis/voice/kevo-clipboard';

describe('typed text verdict', () => {
  it('passes an exact landing, case and spacing aside', () => {
    assert.deepEqual(kevoTypedTextVerdict('Merry Christmas', ' merry  christmas '), { ok: true });
  });

  it('empty intended is not a pass', () => {
    assert.deepEqual(kevoTypedTextVerdict('', 'anything'),
      { ok: false, reason: 'EMPTY_INTENDED' });
    assert.deepEqual(kevoTypedTextVerdict('  ', ''),
      { ok: false, reason: 'EMPTY_INTENDED' });
  });

  it('normalises NFC, zero-width characters and curly quotes', () => {
    assert.deepEqual(kevoTypedTextVerdict('caf\u00e9', 'cafe\u0301'), { ok: true });
    assert.deepEqual(kevoTypedTextVerdict('buy milk', 'buy\u200b milk'), { ok: true });
    assert.deepEqual(kevoTypedTextVerdict("don't stop", 'don’t stop'), { ok: true });
    assert.deepEqual(kevoTypedTextVerdict('say "hi" now', 'say “hi” now'), { ok: true });
  });

  it('catches the whole text typed twice', () => {
    assert.equal(kevoTypedTextVerdict('Merry Christmas', 'Merry Christmas Merry Christmas').ok, false);
    assert.deepEqual(
      kevoTypedTextVerdict('onions, carrots, hummus', 'onions, carrots, hummus onions, carrots, hummus'),
      { ok: false, reason: 'REPEATED' },
    );
    assert.deepEqual(
      kevoTypedTextVerdict('crunchyroll.com', 'crunchyroll.comcrunchyroll.com'),
      { ok: false, reason: 'REPEATED' },
    );
    // Exact two-argument doubling is wrong even when short: the caller
    // said what was meant, and it landed twice.
    assert.deepEqual(kevoTypedTextVerdict('ha', 'ha ha'),
      { ok: false, reason: 'REPEATED' });
  });

  it('short intended text is not a repeated substring of other words', () => {
    assert.deepEqual(kevoTypedTextVerdict('ha', 'happy birthday'),
      { ok: false, reason: 'MISMATCH' });
    assert.deepEqual(kevoTypedTextVerdict('ha', 'ha ha ha'),
      { ok: false, reason: 'EXTRA' });
    assert.deepEqual(kevoTypedTextVerdict('cat', 'concatenate the cats'),
      { ok: false, reason: 'MISMATCH' });
  });

  it('catches a retry glued onto a partial attempt', () => {
    assert.deepEqual(
      kevoTypedTextVerdict('crunchyroll.com', 'cchyroll.comruncrunchyroll.com'),
      { ok: false, reason: 'APPENDED' },
    );
    assert.deepEqual(
      kevoTypedTextVerdict('hello world', 'hello worldhello world'),
      { ok: false, reason: 'REPEATED' },
    );
  });

  it('extra words standing clear are EXTRA, not APPENDED', () => {
    assert.deepEqual(
      kevoTypedTextVerdict('hello', 'hello there'),
      { ok: false, reason: 'EXTRA' },
    );
    assert.deepEqual(
      kevoTypedTextVerdict('buy milk', 'please buy milk today'),
      { ok: false, reason: 'EXTRA' },
    );
  });

  it('names a plain mismatch', () => {
    assert.deepEqual(
      kevoTypedTextVerdict('crunchyroll.com', 'example.com'),
      { ok: false, reason: 'MISMATCH' },
    );
    assert.deepEqual(kevoTypedTextVerdict('buy milk', ''),
      { ok: false, reason: 'MISMATCH' });
  });
});

describe('self-repeat verdict (one dictated argument, no intended text)', () => {
  it('flags a doubled shopping list in every separator shape', () => {
    for (const bad of [
      'onions, carrots, hummus onions, carrots, hummus',
      'onions, carrots, hummus, onions, carrots, hummus',
      'milk, eggs milk, eggs',
      'milk, eggs, milk, eggs',
      'milk, eggsmilk, eggs',
    ]) assert.equal(kevoSelfRepeatVerdict(bad).ok, false, bad);
  });

  it('flags doubled phrases, spaced or glued', () => {
    for (const bad of [
      'buy milk buy milk',
      'buy milkbuy milk',
      'call the bank call the bank',
      'Merry Christmas Merry Christmas',
    ]) assert.equal(kevoSelfRepeatVerdict(bad).ok, false, bad);
  });

  it('leaves intended repetition and ordinary text alone', () => {
    for (const good of [
      'ha ha',
      'no no no no',
      'very very good',
      'I really really want tea',
      'milk, milk',
      'milk milk',
      'buy milk and eggs',
      'call mum tomorrow morning',
    ]) assert.deepEqual(kevoSelfRepeatVerdict(good), { ok: true }, good);
  });

  it('guard refuses a doubled argument on every text-write action, saving nothing', async () => {
    const doubled: Array<[string, Record<string, string>]> = [
      ['take_note', { text: 'buy milk and eggs buy milk and eggs' }],
      ['todo_add', { task: 'call the bank call the bank' }],
      ['add_to_shopping_list', { item: 'milk, eggs, milk, eggs' }],
      ['create_reminder', { message: 'take the bins out take the bins out' }],
      ['remember_fact', { fact: 'I like strong tea I like strong tea' }],
      ['clipboard_copy', { text: 'hello there friend hello there friend' }],
    ];
    for (const [name, args] of doubled) {
      const verdict = guardKevoActionCall(name, args);
      assert.equal(verdict.ok, false, name);
      if (!verdict.ok) {
        assert.equal(verdict.reason, 'REPEATED_TYPED_TEXT', name);
        assert.match(verdict.speechReply, /once more/);
        assert.match(verdict.speechReply, /not saved/);
      }
    }
    // The execute path stops at the guard: the note saver never runs.
    let saved = 0;
    const ctx = { saveQuickNote: async () => { saved += 1; } } as never;
    const res = await executeKevoAction(
      'take_note', { text: 'buy milk and eggs buy milk and eggs' }, ctx);
    assert.equal(res.handled, false);
    assert.equal(saved, 0);
    // Ordinary dictated text still goes through.
    assert.equal(guardKevoActionCall('add_to_shopping_list', { item: 'milk, eggs' }).ok, true);
    assert.equal(guardKevoActionCall('take_note', { text: 'ha ha, funny' }).ok, true);
    assert.equal(guardKevoActionCall('todo_add', { task: '' }).ok, true);
  });
});

describe('mangled host refusal', () => {
  it('flags glued retries, passes ordinary hosts', () => {
    for (const bad of [
      'cchyroll.comruncrunchyroll.com',
      'https://example.comexample.com',
      'example.comexample.com',
      'cchyroll.comruncrunchyroll',
      '//cchyroll.comruncrunchyroll.com',
    ]) assert.equal(kevoMangledHost(bad), true, bad);
    for (const good of [
      'github.com', 'www.example.com', 'mail.example.com',
      'example.co.uk', 'localhost:8765', 'en.wikipedia.org',
      'https://example.com/a?b=c', 'community.example.org',
    ]) assert.equal(kevoMangledHost(good), false, good);
  });

  it('a label merely starting like a TLD is not evidence of gluing', () => {
    for (const good of [
      'mail.company.com', 'www.community.com', 'www.messenger.com',
      'www.network.com', 'mail.network.com', 'www.organic.com',
      'www.deviantart.com', 'www.tvguide.com', 'www.siteground.com',
      'company.com', 'community.com', 'messenger.com', 'network.com',
      'organic.com', 'deviantart.com', 'tvguide.com', 'siteground.com',
      'www.comcast.com', 'example.company', 'example.community',
      'example.network', 'example.organic', 'example.siteground',
    ]) assert.equal(kevoMangledHost(good), false, good);
  });

  it('flags a TLD label glued at the dot, spares second-level patterns', () => {
    for (const bad of [
      'example.com.example.com',
      'crunchyroll.com.crunchyroll.com',
      'example.edu.example.com',
      'example.gov.example.com',
      'example.com.example.co.uk',
      'https://example.com.example.com/path',
    ]) assert.equal(kevoMangledHost(bad), true, bad);
    for (const good of [
      'example.co.uk', 'example.ac.uk', 'example.org.uk',
      'example.com.au', 'example.co.nz', 'example.co.ke',
      'mail.example.co.uk', 'cs.mit.edu', 'example.edu.com',
      'www.example.com', 'api.example.com',
    ]) assert.equal(kevoMangledHost(good), false, good);
  });

  it('canonicalises percent, tab and fullwidth forms like the opener', () => {
    for (const bad of [
      'https://example%2ecom.example.com',
      'https://example.com\t.example.com',
      'example\u3002com\u3002example\u3002com',
      'https://cchyroll%2ecomruncrunchyroll.com',
    ]) assert.equal(kevoMangledHost(bad), true, bad);
    assert.equal(kevoMangledHost('https://www%2eexample.com'), false);
  });

  it('guard refuses the garble and asks for it once more, echoing nothing', () => {
    const verdict = guardKevoActionCall('open_site', { url: 'cchyroll.comruncrunchyroll.com' });
    assert.equal(verdict.ok, false);
    if (!verdict.ok) {
      assert.equal(verdict.reason, 'MANGLED_TYPED_URL');
      assert.equal(verdict.speechReply,
        'That address came through garbled, sir. Say it once more and I will open it.');
      assert.doesNotMatch(verdict.speechReply, /cchyroll|crunchyroll/);
    }
    assert.equal(guardKevoActionCall('open_site', { url: 'crunchyroll.com' }).ok, true);
    assert.equal(guardKevoActionCall('open_site', { url: 'mail.company.com' }).ok, true);
    assert.equal(guardKevoActionCall('open_site', { url: '//example.com' }).ok, true);
    assert.equal(guardKevoActionCall('open_site', { url: 'localhost:8765' }).ok, true);
  });

  it('refuses credentials inside the address and never speaks them', () => {
    for (const url of [
      'https://user:secretpass@example.com',
      '//user:secretpass@example.com',
      'user:secretpass@example.com',
      'https://example.com@evil.example.net',
    ]) {
      const verdict = guardKevoActionCall('open_site', { url });
      assert.equal(verdict.ok, false, url);
      if (!verdict.ok) {
        assert.equal(verdict.reason, 'URL_USERINFO_REFUSED', url);
        assert.doesNotMatch(verdict.speechReply, /secretpass|user|example/);
      }
    }
  });

  it('wires the mangled check into feed and video addresses', () => {
    const feed = guardKevoActionCall('reading_sources',
      { mode: 'add_feed', feed_url: 'https://example.com.example.com/feed.xml' });
    assert.equal(feed.ok, false);
    if (!feed.ok) assert.equal(feed.reason, 'MANGLED_TYPED_URL');
    assert.equal(guardKevoActionCall('reading_sources',
      { mode: 'add_feed', feed_url: 'https://www.community.com/feed.xml' }).ok, true);
    const video = guardKevoActionCall('transcribe_video',
      { url: 'https://cchyroll.comruncrunchyroll.com/watch?v=x' });
    assert.equal(video.ok, false);
    if (!video.ok) assert.equal(video.reason, 'MANGLED_TYPED_URL');
    assert.equal(guardKevoActionCall('transcribe_video',
      { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }).ok, true);
    // A bare video ID is not an address and is not judged as one.
    assert.equal(guardKevoActionCall('transcribe_video',
      { url: 'dQw4w9WgXcQ' }).ok, true);
  });

  it('execute path never opens a mangled address', async () => {
    const opened: string[] = [];
    const ctx = { openUrl: async (u: string) => { opened.push(u); } } as never;
    const bad = await executeKevoAction('open_site', { url: 'cchyroll.comruncrunchyroll.com' }, ctx);
    assert.equal(bad.handled, false);
    assert.deepEqual(opened, []);
    const creds = await executeKevoAction(
      'open_site', { url: 'https://user:secretpass@example.com' }, ctx);
    assert.equal(creds.handled, false);
    assert.doesNotMatch(creds.speechReply, /secretpass/);
    assert.deepEqual(opened, []);
    const good = await executeKevoAction('open_site', { url: 'example.com' }, ctx);
    assert.equal(good.handled, true);
    assert.deepEqual(opened, ['https://example.com']);
  });
});

describe('deterministic fast paths refuse self-doubled dictation', () => {
  const TWICE = 'That came through twice, sir, so I have not saved it. Say it once more and I will.';

  it('shopping and to-do adds refuse a doubled item/task, normal adds still pass', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {}, dryRun: true });
    const shop = await agent.processVoiceInput('add milk, eggs, milk, eggs to my shopping list');
    assert.equal(shop.actionName, 'add_to_shopping_list');
    assert.equal(shop.speechReply, TWICE);
    assert.equal(shop.status, 'failure');
    const todo = await agent.processVoiceInput('add call mum call mum to my to-do list');
    assert.equal(todo.actionName, 'todo_add');
    assert.equal(todo.speechReply, TWICE);
    assert.equal(todo.status, 'failure');
    const okShop = await agent.processVoiceInput('add milk, eggs to my shopping list');
    assert.equal(okShop.status, 'success');
    const okTodo = await agent.processVoiceInput('add call mum to my to-do list');
    assert.equal(okTodo.status, 'success');
  });

  it('take_note refuses a doubled note and saves nothing; a normal note saves', async () => {
    const saved: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      saveQuickNote: async (text) => { saved.push(text); },
    });
    const bad = await agent.processVoiceInput('take a note buy milk buy milk');
    assert.equal(bad.actionName, 'take_note');
    assert.equal(bad.speechReply, TWICE);
    assert.deepEqual(saved, []);
    const good = await agent.processVoiceInput('take a note buy milk');
    assert.equal(good.status, 'success');
    assert.deepEqual(saved, ['buy milk']);
  });

  it('quick note receipts distinguish acknowledged writes from readback and dry-run', async () => {
    const writes: string[] = [];
    const saveQuickNote = async (text: string) => { writes.push(text); };
    const phrase = 'Ha ha,  Funny';
    const agent = new JarvisVoiceAgent({ switchView: () => {}, saveQuickNote });
    const model = await executeKevoAction('take_note', { text: phrase }, { saveQuickNote } as never);
    const voice = await agent.processVoiceInput(`take a note ${phrase}`);
    for (const reply of [model, voice]) {
      assert.equal(reply.status, 'success');
      assert.equal(reply.verified, false);
      assert.match(reply.speechReply, /save acknowledged/i);
      assert.match(reply.verificationDetails ?? '', /without a stored-text readback/);
      assert.ok(!reply.speechReply.includes(phrase));
    }
    assert.deepEqual(writes, [phrase, phrase]);

    const dry = new JarvisVoiceAgent({ switchView: () => {}, saveQuickNote, dryRun: true });
    const modelDry = await executeKevoAction('take_note', { text: phrase }, { saveQuickNote, dryRun: true } as never);
    const voiceDry = await dry.processVoiceInput(`take a note ${phrase}`);
    for (const reply of [modelDry, voiceDry]) {
      assert.equal(reply.status, 'unverified');
      assert.equal(reply.verified, false);
      assert.match(reply.speechReply, /nothing was written/i);
    }
    assert.deepEqual(writes, [phrase, phrase]);
  });

  it('remember refuses a doubled fact and saves nothing; a normal fact saves', async () => {
    const facts: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      rememberFact: async (fact) => { facts.push(fact); },
    });
    const bad = await agent.processVoiceInput('remember that my dog is Milo my dog is Milo');
    assert.equal(bad.actionName, 'remember_fact');
    assert.equal(bad.speechReply, TWICE);
    assert.deepEqual(facts, []);
    const good = await agent.processVoiceInput('remember that my dog is Milo');
    assert.equal(good.actionName, 'remember_fact');
    assert.deepEqual(facts, ['my dog is Milo']);
  });

  it('every reminder parser refuses a doubled message and creates nothing', async () => {
    const created: string[] = [];
    const agent = new JarvisVoiceAgent({
      switchView: () => {},
      announce: () => {},
      createReminder: async (message) => { created.push(message); },
    });
    try {
      for (const said of [
        'remind me to call mum call mum',
        'remind me at 7 am to call mum call mum',
        'remind me to call mum call mum at 7 am',
        'remind me in 5 minutes to call mum call mum',
      ]) {
        const res = await agent.processVoiceInput(said);
        assert.equal(res.actionName, 'create_reminder', said);
        assert.equal(res.speechReply, TWICE, said);
        assert.equal(res.status, 'failure', said);
      }
      assert.deepEqual(created, []);
      const good = await agent.processVoiceInput('remind me to call mum');
      assert.equal(good.actionName, 'create_reminder');
      assert.deepEqual(created, ['call mum']);
    } finally {
      agent.dispose();
    }
  });

  it('clipboard copy refuses doubled text and leaves the clipboard untouched', async () => {
    await memoryClipboardAdapter.writeText('sentinel');
    setClipboardAdapter(memoryClipboardAdapter);
    try {
      const agent = new JarvisVoiceAgent({ switchView: () => {} });
      const bad = await agent.processVoiceInput('copy buy milk buy milk to the clipboard');
      assert.equal(bad.actionName, 'clipboard_copy');
      assert.equal(bad.speechReply, TWICE);
      assert.equal(await memoryClipboardAdapter.readText(), 'sentinel');
      const good = await agent.processVoiceInput('copy buy milk to the clipboard');
      assert.equal(good.status, 'success');
      assert.equal(await memoryClipboardAdapter.readText(), 'buy milk');
    } finally {
      setClipboardAdapter(null);
    }
  });
});
