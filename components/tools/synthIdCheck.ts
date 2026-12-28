export interface BaseMediaInspection {
  format: string;
  credentials: boolean;
  ai: string[];
  fields: string[];
}

export type SpectralLevel = 'elevated' | 'mild' | 'normal';

export interface SpectralAnalysis {
  size: number;
  level: SpectralLevel;
  peakCount: number;
  maxZScore: number;
  highFreqRatio: number;
  spectrumRgba: Uint8ClampedArray;
}

export interface ProvenanceReport {
  format: string;
  credentials: boolean;
  digitalSourceType: string | null;
  generators: string[];
  aiHints: string[];
  privacyFields: string[];
}

export interface AttributionSummary {
  likelyOrigin: string;
  confidence: 'metadata-verified' | 'heuristic-only' | 'none';
  summary: string;
}

const GENERATOR_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Google Gemini / Imagen', pattern: /made with google ai|google\s*ai|imagen|gemini/i },
  { name: 'OpenAI / DALL·E / ChatGPT', pattern: /openai|dall[\s·-]?e|chatgpt|gpt-image/i },
  { name: 'Midjourney', pattern: /midjourney/i },
  { name: 'Adobe Firefly', pattern: /adobe\s*firefly|firefly/i },
  { name: 'Stable Diffusion', pattern: /stable\s*diffusion|automatic1111|negative prompt:/i },
  { name: 'ComfyUI', pattern: /comfyui|"class_type"\s*:\s*"ksampler"/i },
  { name: 'Flux / Black Forest Labs', pattern: /black\s*forest\s*labs|flux\.1|flux\s*pro/i },
  { name: 'Ideogram', pattern: /ideogram/i },
  { name: 'Runway', pattern: /runwayml|runway\s*gen/i },
  { name: 'Sora', pattern: /\bsora\b.*openai|openai.*\bsora\b/i },
];

const SOURCE_TYPE_PATTERN =
  /(trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia|digitalCapture|compositeSynthetic)/i;

const decoder = new TextDecoder('latin1');

/**
 * Extracts readable metadata slices (never raw compressed pixel payloads) to identify
 * explicit AI generator signatures and IPTC DigitalSourceType markers.
 */
function extractMetadataText(bytes: Uint8Array): string {
  const size = bytes.length;
  if (size < 12) return '';
  const view = new DataView(bytes.buffer, bytes.byteOffset, size);
  const text = (a: number, b: number) => decoder.decode(bytes.subarray(a, Math.min(b, size)));
  const word = (i: number) => text(i, i + 4);
  const chunks: string[] = [];
  let scanned = 0;
  let count = 0;
  const pushSlice = (start: number, end: number) => {
    const safeEnd = Math.min(end, size);
    if (safeEnd <= start) return;
    const len = safeEnd - start;
    if (scanned + len > 8 * 1024 * 1024) return;
    scanned += len;
    chunks.push(text(start, safeEnd));
  };

  try {
    if (view.getUint16(0) === 0xffd8) {
      let p = 2;
      while (p + 4 <= size && ++count < 100000 && bytes[p] === 0xff) {
        while (p + 1 < size && bytes[p + 1] === 0xff) p++;
        if (p + 4 > size) break;
        const type = bytes[p + 1];
        if (type === 0xda || type === 0xd9) break;
        const segLen = view.getUint16(p + 2);
        const end = p + 2 + segLen;
        if (end < p + 4 || end > size) break;
        if ((type >= 0xe1 && type <= 0xef) || type === 0xfe) {
          pushSlice(p + 4, end);
        }
        p = end;
      }
    } else if (bytes[0] === 137 && text(1, 8) === 'PNG\r\n\x1a\n') {
      let p = 8;
      while (p + 12 <= size && ++count < 100000) {
        const len = view.getUint32(p);
        const type = word(p + 4);
        const end = p + 12 + len;
        if (end > size) break;
        if (['tEXt', 'iTXt', 'zTXt', 'eXIf', 'caBX', 'C2PA'].includes(type)) {
          pushSlice(p + 8, p + 8 + len);
        }
        if (type === 'IEND') break;
        p = end;
      }
    } else if (word(0) === 'RIFF' && word(8) === 'WEBP') {
      let p = 12;
      while (p + 8 <= size && ++count < 100000) {
        const type = word(p);
        const len = view.getUint32(p + 4, true);
        const end = p + 8 + len + (len % 2);
        if (end > size) break;
        if (['EXIF', 'XMP ', 'C2PA', 'caBX'].includes(type)) {
          pushSlice(p + 8, p + 8 + len);
        }
        p = end;
      }
    }
  } catch {
    // Fallback to inspectMedia findings only
  }

  return chunks.join('\n');
}

export function extractProvenance(bytes: Uint8Array, base?: BaseMediaInspection): ProvenanceReport {
  const metaText = extractMetadataText(bytes);

  const generators = new Set<string>();
  for (const { name, pattern } of GENERATOR_PATTERNS) {
    if (pattern.test(metaText)) generators.add(name);
  }
  for (const hint of base?.ai ?? []) {
    for (const { name, pattern } of GENERATOR_PATTERNS) {
      if (pattern.test(hint)) generators.add(name);
    }
  }

  const sourceMatch = metaText.match(SOURCE_TYPE_PATTERN);
  const credentials = Boolean(base?.credentials || /c2pa|contentcredentials/i.test(metaText));

  let format = base?.format ?? 'UNKNOWN';
  if (!base && bytes.length >= 12) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) format = 'JPEG';
    else if (bytes[0] === 137 && decoder.decode(bytes.subarray(1, 8)) === 'PNG\r\n\x1a\n') format = 'PNG';
    else if (decoder.decode(bytes.subarray(0, 4)) === 'RIFF' && decoder.decode(bytes.subarray(8, 12)) === 'WEBP') format = 'WebP';
    else if (decoder.decode(bytes.subarray(4, 8)) === 'ftyp') format = decoder.decode(bytes.subarray(8, 12)) === 'qt  ' ? 'MOV' : 'MP4';
  }

  return {
    format,
    credentials,
    digitalSourceType: sourceMatch ? sourceMatch[1] : null,
    generators: [...generators],
    aiHints: base?.ai ?? [],
    privacyFields: base?.fields ?? [],
  };
}

/**
 * In-place radix-2 Cooley-Tukey 1D FFT. Length n must be a power of 2.
 */
function fft1d(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

/**
 * Runs a 2D FFT on a square power-of-2 luma buffer (default 256x256) to inspect
 * mid/high-frequency periodic peaks (carrier-like spikes or upsampling grids).
 */
export function analyzeSpectrum2D(luma: Float32Array | Uint8Array, size = 256): SpectralAnalysis {
  if ((size & (size - 1)) !== 0 || size < 32) {
    throw new Error('FFT size must be a power of 2 >= 32.');
  }
  if (luma.length < size * size) {
    throw new Error('Input luma buffer is smaller than size * size.');
  }

  // Compute mean and apply 2D Hann window to reduce edge-leakage cross artifacts
  let mean = 0;
  const total = size * size;
  for (let i = 0; i < total; i++) mean += luma[i];
  mean /= total;

  const hann = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }

  const re = new Float64Array(total);
  const im = new Float64Array(total);
  for (let y = 0; y < size; y++) {
    const wy = hann[y];
    const rowOff = y * size;
    for (let x = 0; x < size; x++) {
      re[rowOff + x] = (luma[rowOff + x] - mean) * wy * hann[x];
    }
  }

  // Row-wise 1D FFT
  const rowRe = new Float64Array(size);
  const rowIm = new Float64Array(size);
  for (let y = 0; y < size; y++) {
    const off = y * size;
    rowRe.set(re.subarray(off, off + size));
    rowIm.fill(0);
    fft1d(rowRe, rowIm);
    re.set(rowRe, off);
    im.set(rowIm, off);
  }

  // Column-wise 1D FFT
  const colRe = new Float64Array(size);
  const colIm = new Float64Array(size);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      colRe[y] = re[y * size + x];
      colIm[y] = im[y * size + x];
    }
    fft1d(colRe, colIm);
    for (let y = 0; y < size; y++) {
      re[y * size + x] = colRe[y];
      im[y * size + x] = colIm[y];
    }
  }

  // Compute shifted log-magnitude spectrum (DC at center)
  const half = size >> 1;
  const logMag = new Float64Array(total);
  let minLog = Infinity;
  let maxLog = -Infinity;
  let lowEnergy = 0;
  let highEnergy = 0;

  for (let y = 0; y < size; y++) {
    const sy = (y + half) & (size - 1);
    const dy = sy - half;
    for (let x = 0; x < size; x++) {
      const sx = (x + half) & (size - 1);
      const dx = sx - half;
      const idx = y * size + x;
      const mag = Math.hypot(re[idx], im[idx]);
      const lm = Math.log1p(mag);
      logMag[sy * size + sx] = lm;
      if (lm < minLog) minLog = lm;
      if (lm > maxLog) maxLog = lm;

      const r = Math.hypot(dx, dy);
      if (r >= 4 && r < half * 0.45) lowEnergy += mag;
      else if (r >= half * 0.45 && r < half * 0.95) highEnergy += mag;
    }
  }

  // Radial ring baseline stats (rings of width 4 px) to detect narrowband carrier spikes
  const numRings = Math.ceil(half / 4) + 1;
  const ringSum = new Float64Array(numRings);
  const ringSq = new Float64Array(numRings);
  const ringCnt = new Uint32Array(numRings);

  const minR = Math.max(12, Math.floor(size * 0.06));
  const maxR = Math.floor(half * 0.92);

  for (let y = 0; y < size; y++) {
    const dy = y - half;
    if (Math.abs(dy) <= 3) continue; // ignore horizontal axis leakage
    for (let x = 0; x < size; x++) {
      const dx = x - half;
      if (Math.abs(dx) <= 3) continue; // ignore vertical axis leakage
      const r = Math.hypot(dx, dy);
      if (r < minR || r > maxR) continue;
      const ring = Math.min(numRings - 1, Math.floor(r / 4));
      const v = logMag[y * size + x];
      ringSum[ring] += v;
      ringSq[ring] += v * v;
      ringCnt[ring]++;
    }
  }

  const ringMean = new Float64Array(numRings);
  const ringStd = new Float64Array(numRings);
  for (let r = 0; r < numRings; r++) {
    if (ringCnt[r] > 0) {
      ringMean[r] = ringSum[r] / ringCnt[r];
      const variance = Math.max(0, ringSq[r] / ringCnt[r] - ringMean[r] * ringMean[r]);
      ringStd[r] = Math.sqrt(variance);
    }
  }

  // Detect isolated local-maxima peaks in upper half-plane (FFT of real signal is symmetric)
  let peakCount = 0;
  let maxZScore = 0;
  const peakMask = new Uint8Array(total);

  for (let y = 1; y < half; y++) {
    const dy = y - half;
    if (Math.abs(dy) <= 3) continue;
    for (let x = 1; x < size - 1; x++) {
      const dx = x - half;
      if (Math.abs(dx) <= 3) continue;
      const r = Math.hypot(dx, dy);
      if (r < minR || r > maxR) continue;

      const idx = y * size + x;
      const v = logMag[idx];
      // Check 3x3 local maximum
      if (
        v < logMag[idx - 1] || v < logMag[idx + 1] ||
        v < logMag[idx - size] || v < logMag[idx + size] ||
        v < logMag[idx - size - 1] || v < logMag[idx - size + 1] ||
        v < logMag[idx + size - 1] || v < logMag[idx + size + 1]
      ) {
        continue;
      }

      const ring = Math.min(numRings - 1, Math.floor(r / 4));
      const std = ringStd[ring];
      if (std < 1e-4) continue;
      const z = (v - ringMean[ring]) / std;
      if (z > maxZScore) maxZScore = z;
      if (z >= 4.4) {
        peakCount++;
        peakMask[idx] = 1;
        // Mark symmetric twin for visualization
        const symY = (size - y) & (size - 1);
        const symX = (size - x) & (size - 1);
        peakMask[symY * size + symX] = 1;
      }
    }
  }

  // Render RGBA spectrum heatmap (teal/amber palette, red highlights on strong spikes)
  const spectrumRgba = new Uint8ClampedArray(total * 4);
  const span = Math.max(1e-6, maxLog - minLog);
  for (let i = 0; i < total; i++) {
    const t = Math.pow(Math.max(0, Math.min(1, (logMag[i] - minLog) / span)), 0.85);
    const o = i * 4;
    if (peakMask[i]) {
      spectrumRgba[o] = 249;
      spectrumRgba[o + 1] = 115;
      spectrumRgba[o + 2] = 22;
      spectrumRgba[o + 3] = 255;
    } else {
      spectrumRgba[o] = Math.round(12 + t * 220);
      spectrumRgba[o + 1] = Math.round(18 + Math.pow(t, 0.7) * 210);
      spectrumRgba[o + 2] = Math.round(32 + (1 - Math.abs(t - 0.5) * 2) * 185);
      spectrumRgba[o + 3] = 255;
    }
  }

  const highFreqRatio = lowEnergy > 0 ? highEnergy / (lowEnergy + highEnergy) : 0;

  let level: SpectralLevel = 'normal';
  if ((peakCount >= 4 && maxZScore >= 5.0) || maxZScore >= 6.5) {
    level = 'elevated';
  } else if (peakCount >= 2 || maxZScore >= 4.6) {
    level = 'mild';
  }

  return {
    size,
    level,
    peakCount,
    maxZScore: Number(maxZScore.toFixed(2)),
    highFreqRatio: Number(highFreqRatio.toFixed(3)),
    spectrumRgba,
  };
}

export function summarizeAttribution(
  provenance: ProvenanceReport,
  spectral: SpectralAnalysis | null,
  cameraLabel: string | null,
): AttributionSummary {
  if (provenance.generators.length > 0) {
    return {
      likelyOrigin: provenance.generators.join(', '),
      confidence: 'metadata-verified',
      summary: `Explicit generator signature found in file metadata (${provenance.generators.join(', ')}).`,
    };
  }

  if (provenance.digitalSourceType && /algorithmic|synthetic/i.test(provenance.digitalSourceType)) {
    return {
      likelyOrigin: `AI-generated (${provenance.digitalSourceType})`,
      confidence: 'metadata-verified',
      summary: `IPTC DigitalSourceType declares synthetic/AI generation, though no specific vendor name was found.`,
    };
  }

  if (provenance.credentials) {
    return {
      likelyOrigin: 'C2PA Content Credentials present (issuer unverified)',
      confidence: 'metadata-verified',
      summary: 'A C2PA provenance marker was found in the container. Cryptographic signature verification requires a C2PA trust-list validator.',
    };
  }

  if (spectral?.level === 'elevated') {
    return {
      likelyOrigin: 'Unknown creator · elevated spectral spikes',
      confidence: 'heuristic-only',
      summary: `No generator metadata found, but 2D FFT detected ${spectral.peakCount} narrowband frequency spikes (max z=${spectral.maxZScore}). This can indicate an invisible watermark carrier, diffusion upsampling, or periodic texture—not proof of a specific AI vendor.`,
    };
  }

  if (cameraLabel) {
    return {
      likelyOrigin: `Camera EXIF: ${cameraLabel}`,
      confidence: 'heuristic-only',
      summary: 'Camera EXIF tags are present and no AI metadata or unusual periodic frequency spikes were detected. EXIF can be edited, and stripped watermarks cannot be ruled out.',
    };
  }

  return {
    likelyOrigin: 'Unknown (no provenance metadata)',
    confidence: 'none',
    summary: 'No C2PA, IPTC, or AI generator tags were found, and 2D FFT showed no strong periodic carrier spikes. Social platforms often strip metadata, and Google SynthID cannot be cryptographically verified outside Google.',
  };
}
