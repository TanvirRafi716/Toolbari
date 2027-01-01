import test from 'node:test';
import assert from 'node:assert/strict';
import {
  paramsForIntensity,
  computePsnr,
  applyGamma,
  addGaussianNoise,
  cropDimensions,
  hasAlpha,
  detectMediaType,
  inferVideoMimeType,
  detectMp4VideoCodec,
  PSNR_FLOOR,
} from '../components/tools/synthStrip.ts';
import { tools } from '../config/tools.ts';

function seededRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('PSNR floor matches synthid_strip.py', () => {
  assert.equal(PSNR_FLOOR, 32.0);
});

test('standard intensity mirrors script defaults', () => {
  const p = paramsForIntensity('standard');
  assert.equal(p.cropFraction, 0.96);
  assert.equal(p.rotationDeg, 0.8);
  assert.equal(p.noiseSigma, 4.0);
});

test('intensities are ordered light < standard < strong', () => {
  const l = paramsForIntensity('light');
  const s = paramsForIntensity('standard');
  const st = paramsForIntensity('strong');
  assert.ok(l.rotationDeg < s.rotationDeg && s.rotationDeg < st.rotationDeg);
  assert.ok(l.noiseSigma < s.noiseSigma && s.noiseSigma < st.noiseSigma);
  assert.ok(l.jpegQuality > s.jpegQuality && s.jpegQuality > st.jpegQuality);
  assert.ok(l.cropFraction > s.cropFraction && s.cropFraction > st.cropFraction);
});

test('computePsnr: identical arrays return Infinity', () => {
  const a = Uint8ClampedArray.from([10, 20, 30, 255]);
  assert.equal(computePsnr(a, Uint8ClampedArray.from(a)), Infinity);
});

test('computePsnr: constant delta of 10 gives 10*log10(65025/100)', () => {
  const ref = Uint8ClampedArray.from([0, 100, 200, 240]);
  const out = Uint8ClampedArray.from([10, 110, 210, 250]);
  const expected = 10 * Math.log10((255 * 255) / 100);
  assert.ok(Math.abs(computePsnr(ref, out) - expected) < 1e-9);
});

test('computePsnr: mismatched lengths throw', () => {
  assert.throws(
    () => computePsnr(new Uint8ClampedArray(4), new Uint8ClampedArray(5)),
    /same length/
  );
});

test('applyGamma: gamma=2 brightens midtones, keeps endpoints', () => {
  const data = Uint8ClampedArray.from([128, 0, 255]);
  applyGamma(data, 2);
  assert.equal(data[0], Math.round(255 * Math.pow(128 / 255, 0.5)));
  assert.ok(data[0] > 128);
  assert.equal(data[1], 0);
  assert.equal(data[2], 255);
});

test('applyGamma: gamma=1 is identity', () => {
  const data = Uint8ClampedArray.from([0, 64, 128, 255]);
  applyGamma(data, 1);
  assert.deepEqual([...data], [0, 64, 128, 255]);
});

test('applyGamma: non-positive gamma throws', () => {
  assert.throws(() => applyGamma(new Uint8ClampedArray(4), 0), /gamma/);
});

test('addGaussianNoise: deterministic with seeded rng', () => {
  const mk = () => Uint8ClampedArray.from([0, 64, 128, 200, 255, 30, 90, 150]);
  const a = mk();
  addGaussianNoise(a, 4, seededRng(42));
  const b = mk();
  addGaussianNoise(b, 4, seededRng(42));
  assert.deepEqual([...a], [...b]);
  assert.notDeepEqual([...a], [...mk()]);
  for (const v of a) assert.ok(v >= 0 && v <= 255);
});

test('addGaussianNoise: clamps at 0 and 255 with large sigma', () => {
  const data = Uint8ClampedArray.from([0, 255, 0, 255, 128, 127]);
  addGaussianNoise(data, 50, seededRng(7));
  for (const v of data) assert.ok(v >= 0 && v <= 255);
});

test('addGaussianNoise: negative sigma throws', () => {
  assert.throws(() => addGaussianNoise(new Uint8ClampedArray(4), -1), /sigma/);
});

test('cropDimensions: center crop of 100x50 at 0.96', () => {
  assert.deepEqual(cropDimensions(100, 50, 0.96), { width: 96, height: 48, x: 2, y: 1 });
});

test('cropDimensions: never returns zero dimensions', () => {
  assert.deepEqual(cropDimensions(1, 1, 0.5), { width: 1, height: 1, x: 0, y: 0 });
});

test('hasAlpha: detects alpha below 255', () => {
  assert.equal(hasAlpha(Uint8ClampedArray.from([255, 255, 255, 255, 0, 0, 0, 254])), true);
  assert.equal(hasAlpha(Uint8ClampedArray.from([255, 255, 255, 255, 10, 20, 30, 255])), false);
});

test('detectMediaType: by MIME type', () => {
  assert.equal(detectMediaType({ type: 'video/mp4', name: 'clip.bin' }), 'video');
  assert.equal(detectMediaType({ type: 'image/png', name: 'img.bin' }), 'image');
});

test('inferVideoMimeType: handles empty/generic MIME types cleanly', () => {
  assert.equal(inferVideoMimeType({ type: '', name: 'clip.mp4' }), 'video/mp4');
  assert.equal(inferVideoMimeType({ type: 'application/octet-stream', name: 'clip.webm' }), 'video/webm');
  assert.equal(inferVideoMimeType({ type: 'video/mp4', name: 'clip.bin' }), 'video/mp4');
});

test('detectMp4VideoCodec: identifies H.265/HEVC, AV1, and H.264 FourCC markers', () => {
  const hevc = new TextEncoder().encode('ftypisom...moov...stsd...hvc1...mdat');
  const av1 = new TextEncoder().encode('ftypmp42...stsd...av01...mdat');
  const h264 = new TextEncoder().encode('ftypisom...stsd...avc1...mdat');
  assert.equal(detectMp4VideoCodec(hevc), 'H.265 (HEVC)');
  assert.equal(detectMp4VideoCodec(av1), 'AV1');
  assert.equal(detectMp4VideoCodec(h264), 'H.264 (AVC)');
});

test('detectMediaType: falls back to extension', () => {
  assert.equal(detectMediaType({ type: '', name: 'CLIP.MOV' }), 'video');
  assert.equal(detectMediaType({ type: '', name: 'photo.jpeg' }), 'image');
});

test('detectMediaType: unknown type throws', () => {
  assert.throws(() => detectMediaType({ type: 'application/pdf', name: 'doc.pdf' }), /Unsupported/);
});

test('synth-id-remover registered once and active', () => {
  const matches = tools.filter(t => t.slug === 'synth-id-remover');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].status, 'active');
  assert.equal(matches[0].category, 'image');
  assert.equal(matches[0].isNew, true);
  assert.ok(matches[0].faqs.length >= 3);
});