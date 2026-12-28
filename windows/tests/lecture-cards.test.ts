import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseLectureTranscript,lectureCitation,lectureAnkiText,MAX_TRANSCRIPT_BYTES} from '../src/workspace/lecture-cards.ts';
import {transcriptionToMarkdownNote} from '../src/workspace/transcription.ts';
const source=transcriptionToMarkdownNote({text:'Two lines.',segments:[{id:1,start:0,end:15,text:'Leaves face the sun.'},{id:2,start:15,end:30,text:'A seedling grows toward light.'}]},'Synthetic workshop');
test('parses existing AnF transcript output with relative timestamps',()=>{
  const segments=parseLectureTranscript(source);
  assert.deepEqual(segments,[{start:'00:00',end:'00:15',text:'Leaves face the sun.'},{start:'00:15',end:'00:30',text:'A seedling grows toward light.'}]);
  assert.equal(lectureCitation('workshop.md',segments[1]),'workshop.md · 00:15–00:30 (relative to transcript)');
});
test('malformed and oversized input rejected without partial parsing',()=>{
  for(const bad of ['plain text',source.replace('00:30','00:01'),source.replace('00:30','00:60'),source+'\n> malformed',source.replace('type: voice-memo','type: other'),'x'.repeat(MAX_TRANSCRIPT_BYTES+1)])assert.throws(()=>parseLectureTranscript(bad));
});
test('Anki plain-text two fields escaped, source on back',()=>{
  assert.equal(lectureAnkiText('Q\t"test"','A\nanswer','name.md · 00:15–00:30'), '#separator:Tab\n#html:false\n"Q ""test"""\t"A answer · Source: name.md · 00:15–00:30"\n');
  assert.throws(()=>lectureAnkiText(' ','answer','source'));
  assert.throws(()=>lectureAnkiText('\u0000\u0001','answer','source'));
});
test('formatter-produced continuation text and equal rounded timestamps supported, backwards order rejected',()=>{
  const text=transcriptionToMarkdownNote({text:'Two lines.',segments:[{id:0,start:0.1,end:0.9,text:'First line.\nContinuation.'},{id:1,start:1,end:2,text:'Second.'}]},'Synthetic');
  assert.equal(parseLectureTranscript(text)[0].text,'First line.\nContinuation.');
  assert.equal(parseLectureTranscript(text)[0].end,'00:00');
  assert.throws(()=>parseLectureTranscript(source.replace('[00:00 - 00:15]','[00:20 - 00:25]')));
  assert.throws(()=>parseLectureTranscript(text.replace('First line.\nContinuation.','First line.\n\nContinuation.')));
});
