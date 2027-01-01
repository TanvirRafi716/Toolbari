// Synth ID Remover — pure pipeline logic (no DOM), unit-testable in Node.
// Mirrors the staged, quality-gated approach of synthid_strip.py:
// metadata scrub → geometric disruption → grain/gamma → PSNR quality gate.

export type Intensity = 'light' | 'standard' | 'strong';

export interface StripParams {
  /** Fraction of the original kept by the center crop before rescale (script: 0.96). */
  cropFraction: number;
  /** Micro-rotation in degrees applied after rescale (script: 0.8). */
  rotationDeg: number;
  /** Gaussian noise sigma in 0–255 pixel units (script stage_noise: 4.0). */
  noiseSigma: number;
  /** JPEG re-encode quality for the output (0–100). */
  jpegQuality: number;
  /** Gamma curve applied to midtones (script video filter: eq=gamma=1.02). */
  gamma: number;
}

/** PSNR acceptance floor, verbatim from synthid_strip.py (PSNR_FLOOR = 32.0). */
export const PSNR_FLOOR = 32.0;

/** Disruption presets. Stronger intensity = more crop, rotation, grain, lower quality. */
export function paramsForIntensity(intensity: Intensity): StripParams {
  switch (intensity) {
    case 'light':
      return { cropFraction: 0.98, rotationDeg: 0.4, noiseSigma: 2.5, jpegQuality: 90, gamma: 1.01 };
    case 'strong':
      return { cropFraction: 0.92, rotationDeg: 1.5, noiseSigma: 6.5, jpegQuality: 78, gamma: 1.04 };
    case 'standard':
    default:
      return { cropFraction: 0.96, rotationDeg: 0.8, noiseSigma: 4.0, jpegQuality: 85, gamma: 1.02 };
  }
}

/**
 * Peak signal-to-noise ratio between two equal-length pixel buffers.
 * MSE over all bytes; PSNR = 10 * log10(255² / MSE). Infinity when identical.
 */
export function computePsnr(ref: Uint8ClampedArray, out: Uint8ClampedArray): number {
  if (ref.length !== out.length) {
    throw new Error('computePsnr: ref and out must have the same length');
  }
  if (ref.length === 0) return Infinity;
  let mse = 0;
  for (let i = 0; i < ref.length; i++) {
    const d = ref[i] - out[i];
    mse += d * d;
  }
  mse /= ref.length;
  if (mse === 0) return Infinity;
  return 10 * Math.log10((255 * 255) / mse);
}

/** In-place gamma curve: v → 255 * (v/255)^(1/gamma). gamma > 1 brightens midtones. */
export function applyGamma(data: Uint8ClampedArray, gamma: number): void {
  if (gamma <= 0) {
    throw new Error('applyGamma: gamma must be > 0');
  }
  const inv = 1 / gamma;
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.round(255 * Math.pow(data[i] / 255, inv));
  }
}

/**
 * In-place additive Gaussian noise (Box–Muller). Each element receives a normal
 * deviate with the given sigma; Uint8ClampedArray clamps results to 0–255.
 */
export function addGaussianNoise(
  data: Uint8ClampedArray,
  sigma: number,
  rng: () => number = Math.random
): void {
  if (sigma < 0) {
    throw new Error('addGaussianNoise: sigma must be >= 0');
  }
  for (let i = 0; i < data.length; i += 2) {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    const r = Math.sqrt(-2 * Math.log(u1));
    const theta = 2 * Math.PI * u2;
    data[i] = data[i] + r * Math.cos(theta) * sigma;
    if (i + 1 < data.length) {
      data[i + 1] = data[i + 1] + r * Math.sin(theta) * sigma;
    }
  }
}

/** Center crop window for a given fraction. Never returns zero dimensions. */
export function cropDimensions(
  width: number,
  height: number,
  cropFraction: number
): { width: number; height: number; x: number; y: number } {
  const w = Math.max(1, Math.round(width * cropFraction));
  const h = Math.max(1, Math.round(height * cropFraction));
  return {
    width: w,
    height: h,
    x: Math.max(0, Math.round((width - w) / 2)),
    y: Math.max(0, Math.round((height - h) / 2)),
  };
}

/** True when any sampled alpha byte is below 255 (RGBA layout, every 4th byte). */
export function hasAlpha(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true;
  }
  return false;
}

const VIDEO_EXT = /\.(mp4|mov|webm|mkv|avi|m4v)$/i;
const IMAGE_EXT = /\.(jpg|jpeg|png|webp|gif|bmp|avif|tiff?)$/i;

/** Image vs video routing: MIME type first, filename extension as fallback. */
export function detectMediaType(file: { type: string; name: string }): 'image' | 'video' {
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('image/')) return 'image';
  const name = (file.name || '').toLowerCase();
  if (VIDEO_EXT.test(name)) return 'video';
  if (IMAGE_EXT.test(name)) return 'image';
  throw new Error(`Unsupported file type: ${file.type || file.name || 'unknown'}`);
}

/** Infer a clean browser-recognized video MIME type when File.type is empty or generic. */
export function inferVideoMimeType(file: { type: string; name: string }): string {
  const type = (file.type || '').toLowerCase().trim();
  if (type.startsWith('video/') && type !== 'video/x-msvideo') return type;
  const name = (file.name || '').toLowerCase();
  if (name.endsWith('.webm')) return 'video/webm';
  if (name.endsWith('.mov')) return 'video/quicktime';
  if (name.endsWith('.mkv')) return 'video/x-matroska';
  return 'video/mp4';
}

/**
 * Lightweight scan of MP4 container bytes for common video codec FourCC tags
 * so we can explain *why* a browser rejected an .mp4 file (e.g. HEVC/H.265 vs H.264).
 */
export function detectMp4VideoCodec(bytes: Uint8Array): string | null {
  if (bytes.length < 16) return null;
  let ascii = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ';
  }
  if (/\b(?:hvc1|hev1)\b/.test(ascii)) return 'H.265 (HEVC)';
  if (/\bav01\b/.test(ascii)) return 'AV1';
  if (/\bvp09\b/.test(ascii)) return 'VP9';
  if (/\b(?:avc1|avc3)\b/.test(ascii)) return 'H.264 (AVC)';
  if (/\bmp4v\b/.test(ascii)) return 'MPEG-4 Visual (mp4v)';
  return null;
}