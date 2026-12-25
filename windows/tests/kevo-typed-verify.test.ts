/**
 * Typed-text verification (Dec 25, 2026). Field lesson from a phone
 * voice agent test: dictation typed a greeting twice, repeated a
 * shopping list, and glued a retry onto a half-typed address, then
 * acted on the garble. AnF checks what landed against what was meant
 * and refuses a mangled host instead of opening the wrong site.
 * Synthetic strings only; device behaviour stays UNVERIFIED.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  guardKevoActionCall, kevoMangledHost, kevoTypedTextVerdict,
} from '../src/workspace/jarvis/voice/kevo-action-guard';
import { executeKevoAction } from '../src/workspace/jarvis/voice/kevo-actions';

describe('typed text verdict', () => {
  it('passes an exact landing, case and spacing aside', () => {
    assert.deepEqual(kevoTypedTextVerdict('Merry Christmas', ' merry  christmas '), { ok: true });
    assert.deepEqual(kevoTypedTextVerdict('', 'anything'), { ok: true });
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
  });

  it('catches a retry appended to a partial attempt', () => {
    assert.deepEqual(
      kevoTypedTextVerdict('crunchyroll.com', 'cchyroll.comruncrunchyroll.com'),
      { ok: false, reason: 'APPENDED' },
    );
    assert.deepEqual(
      kevoTypedTextVerdict('hello', 'hello there'),
      { ok: false, reason: 'APPENDED' },
    );
  });

  it('names a plain mismatch', () => {
    assert.deepEqual(
      kevoTypedTextVerdict('crunchyroll.com', 'example.com'),
      { ok: false, reason: 'MISMATCH' },
    );
  });
});

describe('mangled host refusal', () => {
  it('flags glued retries, passes ordinary hosts', () => {
    for (const bad of [
      'cchyroll.comruncrunchyroll.com',
      'https://example.comexample.com',
      'example.comexample.com',
    ]) assert.equal(kevoMangledHost(bad), true, bad);
    for (const good of [
      'github.com', 'www.example.com', 'mail.example.com',
      'example.co.uk', 'localhost:8765', 'en.wikipedia.org',
      'https://example.com/a?b=c', 'community.example.org',
    ]) assert.equal(kevoMangledHost(good), false, good);
  });

  it('guard refuses the garble and asks for it once more', () => {
    const verdict = guardKevoActionCall('open_site', { url: 'cchyroll.comruncrunchyroll.com' });
    assert.equal(verdict.ok, false);
    if (!verdict.ok) {
      assert.equal(verdict.reason, 'MANGLED_TYPED_URL');
      assert.match(verdict.speechReply, /garbled/);
    }
    assert.equal(guardKevoActionCall('open_site', { url: 'crunchyroll.com' }).ok, true);
  });

  it('execute path never opens a mangled address', async () => {
    const opened: string[] = [];
    const ctx = { openUrl: async (u: string) => { opened.push(u); } } as never;
    const bad = await executeKevoAction('open_site', { url: 'cchyroll.comruncrunchyroll.com' }, ctx);
    assert.equal(bad.handled, false);
    assert.deepEqual(opened, []);
    const good = await executeKevoAction('open_site', { url: 'example.com' }, ctx);
    assert.equal(good.handled, true);
    assert.deepEqual(opened, ['https://example.com']);
  });
});
