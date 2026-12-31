import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Inspect only static display copy, never instantiate a timeline, record, or replay.
const source=readFileSync(new URL('../src/workspace/jarvis/session-timeline.ts',import.meta.url),'utf8');
test('passive text headings do not claim heard or spoken provenance',()=>{
  assert.doesNotMatch(source,/title: 'Heard \/ said'/);
  assert.match(source,/title: 'Text entries \(may be partial\)'/);
  assert.match(source,/text may be partial, incomplete or unspoken/);
});
test('an empty chosen timeline and absent row do not claim that nothing happened',()=>{
  assert.match(source,/No retained events on this timeline/);
  assert.match(source,/row.value === null \? 'No retained entry'/);
  assert.match(source,/Missing entries are not proof[\s\S]*?nothing happened/);
  assert.doesNotMatch(source,/No session events yet\. Turn the microphone/);
});
test('clear and bounded display wording do not misrepresent retained facts',()=>{
  assert.match(source,/bounded display[\s\S]*?of retained entries/);
  assert.match(source,/Clear removes retained session events; static facts remain/);
});
