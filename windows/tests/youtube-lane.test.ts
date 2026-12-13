import {test} from 'node:test';
import assert from 'node:assert/strict';
import {KENYAN_SHELVES,addPick,isYouTubeEmbedUrl,parsePicks,parseYouTubeLaneId,parseYouTubePlaylistId,removePick,youTubeEmbedUrl,youTubePlaylistEmbedUrl,youTubeVideoIdOf} from '../src/workspace/youtube-lane';

test('parses watch, short, embed, music and bare ids',()=>{
 assert.equal(parseYouTubeLaneId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=4'),'dQw4w9WgXcQ');
 assert.equal(parseYouTubeLaneId('https://youtu.be/dQw4w9WgXcQ'),'dQw4w9WgXcQ');
 assert.equal(parseYouTubeLaneId('https://music.youtube.com/watch?v=dQw4w9WgXcQ'),'dQw4w9WgXcQ');
 assert.equal(parseYouTubeLaneId('dQw4w9WgXcQ'),'dQw4w9WgXcQ');
 assert.equal(parseYouTubeLaneId('https://example.com/watch?v=dQw4w9WgXcQ'),null);
 assert.equal(parseYouTubeLaneId('https://www.youtube.com/watch?v=short'),null);
});
test('embed is official nocookie, keyless, controls intact',()=>{
 const url=youTubeEmbedUrl('dQw4w9WgXcQ');
 assert.ok(url.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?'));
 assert.ok(!url.includes('key='));
 assert.ok(isYouTubeEmbedUrl(url));
 assert.throws(()=>youTubeEmbedUrl('bad'));
 assert.ok(youTubePlaylistEmbedUrl('PL1234567890abc').includes('list=PL1234567890abc'));
 assert.equal(parseYouTubePlaylistId('https://www.youtube.com/playlist?list=PL1234567890abc'),'PL1234567890abc');
});
test('youtube items route to embed, others do not',()=>{
 assert.equal(youTubeVideoIdOf({id:'yt:dQw4w9WgXcQ',source:'youtube'}),'dQw4w9WgXcQ');
 assert.equal(youTubeVideoIdOf({id:'stream:yt:dQw4w9WgXcQ'}),'dQw4w9WgXcQ');
 assert.equal(youTubeVideoIdOf({id:'audius:1',source:'audius'}),null);
});
test('picks round-trip, dedupe, remove; shelves cover Kenyan ear',()=>{
 const pick={videoId:'dQw4w9WgXcQ',title:'T',artist:'A',addedAt:1};
 assert.deepEqual(parsePicks(JSON.stringify([pick,{bad:1}])),[pick]);
 assert.equal(addPick([pick],pick).length,1);
 assert.equal(removePick([pick],pick.videoId).length,0);
 assert.deepEqual(KENYAN_SHELVES.map(s=>s.id),['gengetone','afrobeats','amapiano','mugithi','rhumba','gospel-ke','old-school']);
});
