import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseClipboardRequest,
  readClipboard,
  writeClipboard,
  formatClipboardReply,
  formatClipboardFailure,
  setClipboardAdapter,
  memoryClipboardAdapter,
  type ClipboardAdapter,
} from '../src/workspace/jarvis/voice/kevo-clipboard';
import { executeKevoAction, getActionByName } from '../src/workspace/jarvis/voice/kevo-actions';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

const denyingAdapter: ClipboardAdapter = {
  async readText() {
    throw new Error('denied');
  },
  async writeText() {
    throw new Error('denied');
  },
};

describe('Kevo clipboard', () => {
  beforeEach(() => {
    setClipboardAdapter(memoryClipboardAdapter);
  });

  afterEach(() => {
    // Back to the real default (no navigator in node: unavailable).
    setClipboardAdapter(null);
  });

  it('parses copy/write requests', () => {
    assert.deepEqual(parseClipboardRequest('copy hello world to the clipboard'), { kind: 'write', text: 'hello world' });
    assert.deepEqual(parseClipboardRequest('copy the meeting notes to clipboard'), { kind: 'write', text: 'the meeting notes' });
    assert.deepEqual(parseClipboardRequest('put 42 on the clipboard'), { kind: 'write', text: '42' });
    assert.deepEqual(parseClipboardRequest('save this for later to the clipboard'), { kind: 'write', text: 'this for later' });
    assert.equal(parseClipboardRequest('copy that'), null);
    assert.equal(parseClipboardRequest('copy to the clipboard'), null);
  });

  it('parses read requests', () => {
    assert.deepEqual(parseClipboardRequest("what's on the clipboard"), { kind: 'read' });
    assert.deepEqual(parseClipboardRequest('what is on my clipboard'), { kind: 'read' });
    assert.deepEqual(parseClipboardRequest('read the clipboard'), { kind: 'read' });
    assert.deepEqual(parseClipboardRequest('paste from the clipboard'), { kind: 'read' });
    assert.deepEqual(parseClipboardRequest('show me the clipboard'), { kind: 'read' });
    assert.equal(parseClipboardRequest('what is on the table'), null);
    assert.equal(parseClipboardRequest('play music'), null);
  });

  it('writes and reads back through the adapter', async () => {
    assert.deepEqual(await writeClipboard('Hello from Kevo'), { ok: true });
    const read = await readClipboard();
    assert.deepEqual(read, { ok: true, text: 'Hello from Kevo' });
    assert.equal(formatClipboardReply(read.ok ? read.text : ''), 'On your clipboard: Hello from Kevo');
  });

  it('refuses empty writes and reports an empty clipboard', async () => {
    assert.deepEqual(await writeClipboard(''), { ok: false, reason: 'empty' });
    assert.deepEqual(await writeClipboard('   '), { ok: false, reason: 'empty' });
    assert.equal(formatClipboardFailure('empty'), 'Copy what? Tell me the text to put on the clipboard.');
    await writeClipboard('x');
    // Fresh memory adapter state is per-module; overwrite then read empty via a blank adapter.
    setClipboardAdapter({ readText: async () => '', writeText: async () => {} });
    const read = await readClipboard();
    assert.deepEqual(read, { ok: true, text: '' });
    assert.equal(formatClipboardReply(''), 'Your clipboard is empty.');
  });

  it('truncates long clipboard content honestly', () => {
    const long = 'a'.repeat(300);
    const reply = formatClipboardReply(long);
    assert.ok(reply.length < 250);
    assert.match(reply, /…$/);
    assert.equal(formatClipboardReply('short'), 'On your clipboard: short');
  });

  it('reports permission denial honestly instead of pretending success', async () => {
    setClipboardAdapter(denyingAdapter);
    assert.deepEqual(await writeClipboard('hello'), { ok: false, reason: 'denied' });
    assert.deepEqual(await readClipboard(), { ok: false, reason: 'denied' });
    assert.equal(formatClipboardFailure('denied'), 'I could not access the clipboard.');
  });

  it('reports unavailable when the platform exposes no clipboard API', async () => {
    setClipboardAdapter(null);
    assert.deepEqual(await writeClipboard('hello'), { ok: false, reason: 'unavailable' });
    assert.deepEqual(await readClipboard(), { ok: false, reason: 'unavailable' });
    assert.equal(formatClipboardFailure('unavailable'), 'Clipboard access is not available on this device.');
  });

  it('answers through the dispatcher', async () => {
    const agent = new JarvisVoiceAgent({ switchView: () => {} });
    setClipboardAdapter(memoryClipboardAdapter);
    try {
      const copy = await agent.processVoiceInput('copy hello world to the clipboard');
      assert.equal(copy.handled, true);
      assert.equal(copy.actionName, 'clipboard_copy');
      assert.match(copy.speechReply, /Copied to the clipboard/);
      const read = await agent.processVoiceInput("what's on the clipboard");
      assert.equal(read.handled, true);
      assert.equal(read.actionName, 'clipboard_read');
      assert.match(read.speechReply, /On your clipboard: hello world/);
    } finally {
      setClipboardAdapter(null);
    }
    // With no clipboard API (node), Kevo says so instead of pretending.
    const denied = await agent.processVoiceInput("what's on the clipboard");
    assert.equal(denied.handled, true);
    assert.equal(denied.actionName, 'clipboard_read');
    assert.match(denied.speechReply, /not available on this device/);
  });

  it('answers through KEVO_ACTIONS', async () => {
    assert.ok(getActionByName('clipboard_copy'));
    assert.ok(getActionByName('clipboard_read'));
    setClipboardAdapter(memoryClipboardAdapter);
    try {
      const copy = await executeKevoAction('clipboard_copy', { text: 'via action' }, {} as any);
      assert.equal(copy.handled, true);
      assert.equal(copy.actionName, 'clipboard_copy');
      const read = await executeKevoAction('clipboard_read', {}, {} as any);
      assert.equal(read.handled, true);
      assert.match(read.speechReply, /via action/);
    } finally {
      setClipboardAdapter(null);
    }
    const noApi = await executeKevoAction('clipboard_read', {}, {} as any);
    assert.equal(noApi.handled, true);
    assert.match(noApi.speechReply, /not available on this device/);
  });
});
