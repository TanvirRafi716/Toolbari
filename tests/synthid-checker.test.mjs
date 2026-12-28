import test from 'node:test';
import assert from 'node:assert/strict';
import { tools } from '../config/tools.ts';
import {
  analyzeSpectrum2D,
  extractProvenance,
  summarizeAttribution,
} from '../components/tools/synthIdCheck.ts';

const join = (...parts) => Buffer.concat(parts.map(p => Buffer.from(p, 'latin1')));

test('synthid-checker is registered as an active tool', () => {
  const matches = tools.filter(t => t.slug === 'synthid-checker' && t.status === 'active');
  assert.equal(matches.length, 1);
});

test('extractProvenance identifies PNG generator tags and IPTC DigitalSourceType', () => {
  const chunk = (type, value) => join([0, 0, 0, value.length], type, value, [0, 0, 0, 0]);
  const png = join(
    '\x89PNG\r\n\x1a\n',
    chunk('IHDR', '1234567890123'),
    chunk('tEXt', 'Credit\0Made with Google AI · trainedAlgorithmicMedia'),
    chunk('IDAT', 'pixeldata'),
    chunk('IEND', ''),
  );
  const report = extractProvenance(Uint8Array.from(png));
  assert.equal(report.format, 'PNG');
  assert.equal(report.digitalSourceType, 'trainedAlgorithmicMedia');
  assert.ok(report.generators.includes('Google Gemini / Imagen'));

  const summary = summarizeAttribution(report, null, null);
  assert.equal(summary.confidence, 'metadata-verified');
  assert.match(summary.likelyOrigin, /Google Gemini/);
});

test('analyzeSpectrum2D stays normal on smooth gradient image', () => {
  const size = 64;
  const luma = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      luma[y * size + x] = 128 + 40 * Math.sin((x / size) * Math.PI) * Math.cos((y / size) * Math.PI);
    }
  }
  const spec = analyzeSpectrum2D(luma, size);
  assert.equal(spec.size, size);
  assert.equal(spec.spectrumRgba.length, size * size * 4);
  assert.equal(spec.level, 'normal');
});

test('analyzeSpectrum2D detects injected periodic 2D carrier spikes', () => {
  const size = 64;
  const luma = new Float32Array(size * size);
  // Weak deterministic PRNG background + strong mid-frequency 2D sine carrier
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const noise = (rand() - 0.5) * 8;
      const carrier =
        28 * Math.sin((2 * Math.PI * (14 * x + 10 * y)) / size) +
        24 * Math.sin((2 * Math.PI * (18 * x - 12 * y)) / size);
      luma[y * size + x] = 128 + noise + carrier;
    }
  }
  const spec = analyzeSpectrum2D(luma, size);
  assert.ok(spec.peakCount >= 2, `expected >= 2 peaks, got ${spec.peakCount}`);
  assert.ok(spec.maxZScore >= 4.5, `expected maxZScore >= 4.5, got ${spec.maxZScore}`);
  assert.notEqual(spec.level, 'normal');
});
