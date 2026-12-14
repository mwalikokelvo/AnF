import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseNoteInsert, insertAfterLine, matchNotes, formatNoteInsertReply, type NoteInsertRequest, type NoteInsertResult } from '../src/workspace/jarvis/voice/kevo-note-insert';
import { JarvisVoiceAgent } from '../src/workspace/jarvis/voice/jarvis-voice-agent';

const packing = 'Packing\n\n- towels\n- sandals\n- hat\n';

describe('insert text after a line in a saved note (AnF Queued #1, Dec 14, 2026)', () => {
  it('understands the note, the new text and the anchor, in either order', () => {
    const want = { note: 'packing', text: 'sunscreen', anchor: 'towels' };
    for (const q of [
      'in my packing note, add sunscreen after towels',
      'In the packing note add sunscreen after towels.',
      'Kevo, in my packing note, put sunscreen right after towels please',
      'add sunscreen after towels in my packing note',
      'can you insert sunscreen after towels in the packing note?',
      'write sunscreen after "towels" in my packing notes',
    ]) assert.deepEqual(parseNoteInsert(q), want, q);
    assert.deepEqual(parseNoteInsert('in my trip ideas note, add visit Rome after book flights'), { note: 'trip ideas', text: 'visit Rome', anchor: 'book flights' });
  });

  it('leaves other commands alone', () => {
    for (const q of ['add milk to my shopping list', 'take a note: buy sunscreen', 'find my note about towels', 'add sunscreen after towels', 'remind me after lunch to call mum'])
      assert.equal(parseNoteInsert(q), null, q);
  });

  it('inserts after the one matching line and leaves every other byte alone', () => {
    const out = insertAfterLine(packing, 'towels', 'sunscreen');
    assert.equal(out.kind, 'inserted');
    assert.equal(out.kind === 'inserted' && out.draft, 'Packing\n\n- towels\n- sunscreen\n- sandals\n- hat\n');
    assert.equal(out.kind === 'inserted' && out.draft.replace('- sunscreen\n', ''), packing);
  });

  it('keeps Windows line endings, the last line without a newline, indents and checkboxes', () => {
    const crlf = insertAfterLine('a\r\n- towels\r\nb', 'towels', 'sunscreen');
    assert.equal(crlf.kind === 'inserted' && crlf.draft, 'a\r\n- towels\r\n- sunscreen\r\nb');
    const last = insertAfterLine('x\ntowels', 'towels', 'sunscreen');
    assert.equal(last.kind === 'inserted' && last.draft, 'x\ntowels\nsunscreen');
    const lastCrlf = insertAfterLine('x\r\ntowels', 'towels', 'sunscreen');
    assert.equal(lastCrlf.kind === 'inserted' && lastCrlf.draft, 'x\r\ntowels\r\nsunscreen');
    const box = insertAfterLine('  - [x] Towels.\n', 'towels', 'sunscreen');
    assert.equal(box.kind === 'inserted' && box.draft, '  - [x] Towels.\n  - [ ] sunscreen\n');
    const numbered = insertAfterLine('1. towels\n2. hat', 'towels', 'sunscreen');
    assert.equal(numbered.kind === 'inserted' && numbered.draft, '1. towels\nsunscreen\n2. hat');
  });

  it('writes nothing with zero or several matching lines, and names the matches', () => {
    assert.deepEqual(insertAfterLine(packing, 'swimsuit', 'sunscreen'), { kind: 'no-anchor' });
    assert.deepEqual(insertAfterLine('- beach towels\n- bath towels\n', 'towels', 'sunscreen'), { kind: 'many-anchors', lines: ['- beach towels', '- bath towels'] });
    // A line that is the anchor exactly wins over lines that only contain it.
    const exact = insertAfterLine('- beach towels\n- towels\n', 'towels', 'x');
    assert.equal(exact.kind === 'inserted' && exact.draft, '- beach towels\n- towels\n- x\n');
    // Whole words only: "hat" is not in "that".
    assert.deepEqual(insertAfterLine('- that one\n', 'hat', 'x'), { kind: 'no-anchor' });
  });

  it('finds the note by name, exact name first', () => {
    assert.deepEqual(matchNotes(['Packing', 'Groceries'], 'packing'), [0]);
    assert.deepEqual(matchNotes(['Packing list', 'Groceries'], 'packing'), [0]);
    assert.deepEqual(matchNotes(['Packing', 'Packing list'], 'packing'), [0]);
    assert.deepEqual(matchNotes(['Beach packing', 'Ski packing'], 'packing'), [0, 1]);
    assert.deepEqual(matchNotes(['Groceries'], 'packing'), []);
  });

  function agent(result: NoteInsertResult | null, seen: NoteInsertRequest[] = []) {
    return new JarvisVoiceAgent({
      switchView: () => {},
      ...(result ? { insertInNote: async (r: NoteInsertRequest) => { seen.push(r); return result; } } : {}),
    } as any);
  }

  it('is reached by voice and says what happened, never claiming an unsaved change', async () => {
    const seen: NoteInsertRequest[] = [];
    const ok = await agent({ kind: 'inserted', note: 'Packing', text: 'sunscreen', anchor: 'towels' }, seen).processVoiceInput('in my packing note, add sunscreen after towels');
    assert.equal(ok.actionName, 'insert_in_note');
    assert.equal(ok.verified, true);
    assert.equal(ok.speechReply, 'Added "sunscreen" after "towels" in your Packing note, sir.');
    assert.deepEqual(seen, [{ note: 'packing', text: 'sunscreen', anchor: 'towels' }]);

    const many = await agent({ kind: 'many-anchors', note: 'Packing', anchor: 'towels', lines: ['- beach towels', '- bath towels'] }).processVoiceInput('add sunscreen after towels in my packing note');
    assert.equal(many.verified, false);
    assert.equal(many.speechReply, '"towels" is in more than one line of your Packing note: "- beach towels" and "- bath towels". Say the full line, sir. Nothing was changed.');

    const missing = await agent(null).processVoiceInput('in my packing note, add sunscreen after towels');
    assert.equal(missing.actionName, 'insert_in_note');
    assert.equal(missing.status, 'failure');
  });

  it('has a reply for every outcome', () => {
    assert.match(formatNoteInsertReply({ kind: 'no-note', note: 'packing' }), /could not find a note called "packing".*Nothing was changed/);
    assert.match(formatNoteInsertReply({ kind: 'many-notes', names: ['Beach packing', 'Ski packing'] }), /"Beach packing" and "Ski packing"/);
    assert.match(formatNoteInsertReply({ kind: 'no-anchor', note: 'Packing', anchor: 'swimsuit' }), /no|could not find a line with "swimsuit"/);
  });
});
