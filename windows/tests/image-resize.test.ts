import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitImage, inspectImage, MAX_IMAGE_BYTES } from '../src/workspace/image-resize.js';

function png(w: number, h: number, animated = false) {
  // Header-only structural fixtures; actual decode is verified separately in browser.
  const chunk = (tag:string, data:Buffer) => {
    const head = Buffer.alloc(8);head.writeUInt32BE(data.length);head.write(tag,4);
    return Buffer.concat([head,data,Buffer.alloc(4)]);
  };
  const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),...(animated?[chunk('acTL',Buffer.alloc(8))]:[]),chunk('IDAT',Buffer.from([0])),chunk('IEND',Buffer.alloc(0))]);
}
test('fit respects aspect, original orientation, no upscale, max edge',()=>{
  assert.deepEqual(fitImage(800,400,400),{width:400,height:200});
  assert.deepEqual(fitImage(400,800,400),{width:200,height:400});
  assert.deepEqual(fitImage(1,2000,2),{width:1,height:2});
  assert.deepEqual(fitImage(20,10,1500),{width:20,height:10});
  for(const edge of [0,NaN,1.5,4097]) assert.throws(()=>fitImage(800,400,edge));
});
test('PNG bounded header; refuse animation, over-limit, truncation and other types',()=>{
  assert.deepEqual(inspectImage(png(800,400)),{width:800,height:400,type:'image/png'});
  for(const b of [png(4000,4000),png(0,400),png(50,50,true),png(20,20).subarray(0,20),Buffer.alloc(50),Buffer.alloc(MAX_IMAGE_BYTES+1)]) assert.throws(()=>inspectImage(b));
});
test('JPEG bounded SOF dimensions and end; malformed and oversized rejected',()=>{
  const jpeg=(w:number,h:number)=>Buffer.from([255,216,255,192,0,8,8,h>>8,h&255,w>>8,w&255,0,255,218,0,2,255,217]);
  assert.deepEqual(inspectImage(jpeg(400,800)),{width:400,height:800,type:'image/jpeg'});
  for(const b of [jpeg(4000,4000),jpeg(0,20),jpeg(20,20).subarray(0,15)]) assert.throws(()=>inspectImage(b));
});
