import test from 'node:test';
import assert from 'node:assert/strict';
import { tools } from '../config/tools.ts';
import { inspectMedia } from '../components/tools/inspectMedia.ts';
const join = (...parts) => Buffer.concat(parts.map(p => Buffer.from(p, 'latin1')));
const box = (name, data) => join([0,0,0,8+data.length], name, data);
const scan = b => inspectMedia(Uint8Array.from(b));
test('one active SEO route', () => assert.equal(tools.filter(t=>t.slug==='ai-content-inspector' && t.status==='active').length,1));
test('invalid input and truncated chunks', () => {
  assert.equal(typeof inspectMedia,'function');
  assert.throws(()=>scan([1,2,3]));
  assert.throws(()=>scan(join('RIFF',[24,0,0,0],'WEBP')));
});
const jpeg = join([255,216,255,225,0,9],'Exif\0\0x',[255,218,0,2],'Midjourney',[255,217]);
test('JPEG removes EXIF and ignores compressed data',()=>{
  const r=scan(jpeg);
  assert.equal(r.ai.length,0);
  assert.deepEqual(Buffer.from(r.copy),join([255,216],jpeg.subarray(13)));
});
test('C2PA marker prevents edits',()=>{
  const r=scan(join([255,216,255,235,0,10],'c2paDALL',jpeg.subarray(2)));
  assert.equal(r.credentials,true);
  assert.equal(r.copy,null);
});
for(const brand of ['isom','qt  ']) test(brand+' keeps video offsets and removes location',()=>{
  const b=join(box('ftyp',brand),box('moov',box('udta',box('©xyz','location'))),box('mdat','frames'));
  const result=Buffer.from(scan(b).copy);
  assert.equal(result.length,b.length);
  assert.equal(result.includes('location'),false);
  assert.equal(result.indexOf('frames'),b.indexOf('frames'));
});
test('PNG finds generator hints',()=>{
  const chunk=(type,value)=>join([0,0,0,value.length],type,value,[0,0,0,0]);
  const b=join('\x89PNG\r\n\x1a\n',chunk('IHDR','1234567890123'),chunk('tEXt','Software\0Midjourney'),chunk('IDAT','x'),chunk('IEND',''));
  assert.deepEqual(scan(b).ai,['Midjourney']);
});
test('WebP updates RIFF length',()=>{
  const b=join('RIFF',[24,0,0,0],'WEBPVP8 ',[2,0,0,0],'xxEXIF',[2,0,0,0],'yy');
  assert.equal(scan(b).copy[4],14);
});
test('WebM clears location tag without shifting frames',()=>{
  const b=join([26,69,223,163,135,66,130,132],'webm',[24,83,128,103,255,18,84,195,103,151,115,115,148,103,200,145,69,163,136],'LOCATION',[68,135,131],'xyz');
  const result=Buffer.from(scan(b).copy);
  assert.equal(result.length,b.length);
  assert.equal(result.includes('xyz'),false);
});
