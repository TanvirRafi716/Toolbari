'use client';

import React, { useState, useRef, useCallback } from 'react';
import type { ToolDefinition } from '@/config/tools';
import { ResultPanel } from '@/components/workbench/ResultPanel';
import {
  Wand2,
  Upload,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Film,
  Gauge,
} from 'lucide-react';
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
} from './synthStrip';
import type { Intensity, StripParams } from './synthStrip';

interface StageResult {
  stage: string;
  detail: string;
  psnr?: number;
  accepted: boolean;
}

interface ProcessResult {
  blob: Blob;
  stages: StageResult[];
  ext: string;
}

const INTENSITY_OPTIONS: { value: Intensity; label: string; hint: string }[] = [
  { value: 'light', label: 'Light', hint: 'Barely-there grain, max fidelity' },
  { value: 'standard', label: 'Standard', hint: 'Balanced disruption (recommended)' },
  { value: 'strong', label: 'Strong', hint: 'Maximum watermark disruption' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------- DOM pipeline helpers (Canvas API) ----------

/** Crop → rescale → micro-rotate, mirroring stage_geometric() in synthid_strip.py. */
function drawGeometricFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  params: StripParams
): void {
  const crop = cropDimensions(width, height, params.cropFraction);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate((params.rotationDeg * Math.PI) / 180);
  ctx.drawImage(
    source,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    -width / 2,
    -height / 2,
    width,
    height
  );
  ctx.restore();
}

function drawGeometric(
  source: CanvasImageSource,
  width: number,
  height: number,
  params: StripParams
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  drawGeometricFrame(canvas.getContext('2d')!, source, width, height, params);
  return canvas;
}

function imageDataOf(canvas: HTMLCanvasElement): ImageData {
  return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Geometric stage with PSNR quality gate: try full params, retry once with a
 * gentler rotation/crop, else roll back (stage not applied).
 */
function runGeometricStage(
  source: CanvasImageSource,
  width: number,
  height: number,
  params: StripParams,
  refData: Uint8ClampedArray
): { canvas: HTMLCanvasElement; psnr: number; accepted: boolean; params: StripParams } {
  const canvas = drawGeometric(source, width, height, params);
  const psnr = computePsnr(refData, imageDataOf(canvas).data);
  if (psnr >= PSNR_FLOOR) {
    return { canvas, psnr, accepted: true, params };
  }
  // Gentle retry: half the rotation, crop moved halfway back to 100%.
  const gentle: StripParams = {
    ...params,
    rotationDeg: params.rotationDeg / 2,
    cropFraction: (params.cropFraction + 1) / 2,
  };
  const gentleCanvas = drawGeometric(source, width, height, gentle);
  const gentlePsnr = computePsnr(refData, imageDataOf(gentleCanvas).data);
  if (gentlePsnr >= PSNR_FLOOR) {
    return { canvas: gentleCanvas, psnr: gentlePsnr, accepted: true, params: gentle };
  }
  return { canvas, psnr, accepted: false, params };
}

/**
 * Grain & gamma stage with PSNR quality gate: full params, then a gentle
 * retry (half sigma, gamma 1), else roll back to a clean copy of the source.
 */
function runGrainStage(
  source: HTMLCanvasElement,
  params: StripParams,
  refData: Uint8ClampedArray
): { canvas: HTMLCanvasElement; psnr: number; accepted: boolean } {
  const w = source.width;
  const h = source.height;
  const makeGrain = (p: StripParams): { canvas: HTMLCanvasElement; psnr: number } => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, w, h);
    applyGamma(data.data, p.gamma);
    addGaussianNoise(data.data, p.noiseSigma);
    ctx.putImageData(data, 0, 0);
    return { canvas, psnr: computePsnr(refData, data.data) };
  };
  const first = makeGrain(params);
  if (first.psnr >= PSNR_FLOOR) {
    return { canvas: first.canvas, psnr: first.psnr, accepted: true };
  }
  const gentle = makeGrain({ ...params, noiseSigma: params.noiseSigma / 2, gamma: 1 });
  if (gentle.psnr >= PSNR_FLOOR) {
    return { canvas: gentle.canvas, psnr: gentle.psnr, accepted: true };
  }
  // Roll back: keep the source untouched (metadata strip still applies on encode).
  const plain = document.createElement('canvas');
  plain.width = w;
  plain.height = h;
  plain.getContext('2d')!.drawImage(source, 0, 0);
  return { canvas: plain, psnr: gentle.psnr, accepted: false };
}

// ---------- Image pipeline ----------

async function processImage(file: File, params: StripParams): Promise<ProcessResult> {
  const bitmap = await createImageBitmap(file);
  const w = bitmap.width;
  const h = bitmap.height;

  const refCanvas = document.createElement('canvas');
  refCanvas.width = w;
  refCanvas.height = h;
  refCanvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  const refData = imageDataOf(refCanvas).data;

  const stages: StageResult[] = [
    {
      stage: 'Metadata scrub',
      detail: 'Canvas re-encode drops EXIF, XMP and C2PA blocks',
      accepted: true,
    },
  ];

  const geom = runGeometricStage(bitmap, w, h, params, refData);
  stages.push({
    stage: 'Geometric resample',
    detail: geom.accepted
      ? `Center crop ${Math.round(geom.params.cropFraction * 100)}% → rescale → ${geom.params.rotationDeg.toFixed(2)}° micro-rotation`
      : `Rolled back — below the ${PSNR_FLOOR} dB floor even after a gentler retry`,
    psnr: geom.psnr,
    accepted: geom.accepted,
  });

  const grain = runGrainStage(geom.accepted ? geom.canvas : refCanvas, params, refData);
  stages.push({
    stage: 'Grain & gamma',
    detail: grain.accepted
      ? `Gaussian grain σ=${params.noiseSigma} + gamma ${params.gamma} + re-compress q${params.jpegQuality}`
      : `Rolled back — grain stayed below the ${PSNR_FLOOR} dB floor`,
    psnr: grain.psnr,
    accepted: grain.accepted,
  });

  const alpha = hasAlpha(refData);
  const mime = alpha ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) =>
    grain.canvas.toBlob(resolve, mime, alpha ? undefined : params.jpegQuality / 100)
  );
  if (!blob) throw new Error('Could not encode the processed image. Try a smaller file.');
  bitmap.close();
  return { blob, stages, ext: alpha ? 'png' : 'jpg' };
}

// ---------- Video pipeline ----------

async function readHeadAndTailBytes(file: File): Promise<Uint8Array> {
  const chunk = 262_144; // 256 KB from start + 256 KB from end (moov atom can be at start or end)
  if (file.size <= chunk * 2) {
    return new Uint8Array(await file.arrayBuffer());
  }
  const head = new Uint8Array(await file.slice(0, chunk).arrayBuffer());
  const tail = new Uint8Array(await file.slice(file.size - chunk).arrayBuffer());
  const combined = new Uint8Array(head.length + tail.length);
  combined.set(head, 0);
  combined.set(tail, head.length);
  return combined;
}

async function processVideo(
  file: File,
  params: StripParams,
  onProgress: (text: string) => void
): Promise<ProcessResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Your browser does not support MediaRecorder, needed to re-encode video. Try Chrome, Edge or Firefox.'
    );
  }

  // Ensure a valid video MIME type on the Blob URL (Windows/downloads often leave file.type empty or octet-stream)
  const inferredMime = inferVideoMimeType(file);
  const typedBlob =
    file.type && file.type.toLowerCase().startsWith('video/')
      ? file
      : new Blob([file], { type: inferredMime });
  const url = URL.createObjectURL(typedBlob);

  // Mount video off-screen in the DOM so Chrome/Safari/Edge reliably decode frames
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.style.position = 'fixed';
  video.style.left = '-9999px';
  video.style.top = '-9999px';
  video.style.width = '1px';
  video.style.height = '1px';
  video.style.opacity = '0.001';
  video.style.pointerEvents = 'none';
  document.body.appendChild(video);

  const cleanupVideo = () => {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    } catch {
      /* ignore cleanup errors */
    }
    URL.revokeObjectURL(url);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve();
      };
      const fail = async () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);

        // Diagnose why the browser couldn't decode this file (e.g. HEVC/H.265 or AV1 inside .mp4)
        let detectedCodec: string | null = null;
        try {
          const sampleBytes = await readHeadAndTailBytes(file);
          detectedCodec = detectMp4VideoCodec(sampleBytes);
        } catch {
          /* ignore */
        }

        const mediaErr = video.error;
        if (detectedCodec === 'H.265 (HEVC)') {
          reject(
            new Error(
              'This MP4 uses H.265 (HEVC) video codec, which your browser cannot decode natively. Convert it to standard H.264 MP4 or WebM (or try Microsoft Edge / Safari).'
            )
          );
          return;
        }
        if (detectedCodec === 'AV1' || detectedCodec === 'MPEG-4 Visual (mp4v)') {
          reject(
            new Error(
              `This MP4 uses the ${detectedCodec} codec, which this browser cannot decode here. Re-export as standard H.264 (8-bit) MP4 or WebM.`
            )
          );
          return;
        }
        if (detectedCodec === 'H.264 (AVC)') {
          reject(
            new Error(
              `Your browser failed to decode this H.264 MP4 (often 10-bit High 10 profile or corrupted stream${mediaErr?.code ? `, MediaError ${mediaErr.code}` : ''}). Re-encode to 8-bit H.264 MP4 or WebM.`
            )
          );
          return;
        }
        reject(
          new Error(
            `Could not decode this video in the browser${mediaErr?.code ? ` (MediaError ${mediaErr.code})` : ''}. Make sure it is a standard 8-bit H.264 MP4 or WebM file.`
          )
        );
      };

      const timeout = setTimeout(() => {
        if (video.readyState >= 2) {
          done();
        } else {
          void fail();
        }
      }, 15000);

      video.addEventListener('loadeddata', done, { once: true });
      video.addEventListener('canplay', done, { once: true });
      video.addEventListener('error', () => void fail(), { once: true });

      video.src = url;
      video.load();

      if (video.readyState >= 2) {
        done();
      }
    });

    // Force-decode the first frame if needed so canvas drawImage paints a real frame.
    if (video.videoWidth === 0 || video.readyState < 2) {
      await new Promise<void>((resolve) => {
        const fallback = setTimeout(resolve, 2500);
        video.addEventListener(
          'seeked',
          () => {
            clearTimeout(fallback);
            resolve();
          },
          { once: true }
        );
        try {
          video.currentTime = Math.min(0.05, Number.isFinite(video.duration) && video.duration > 0 ? video.duration / 10 : 0.01);
        } catch {
          clearTimeout(fallback);
          resolve();
        }
      });
    } else {
      // Nudge seek slightly so first frame is guaranteed painted
      await new Promise<void>((resolve) => {
        const fallback = setTimeout(resolve, 1500);
        video.addEventListener(
          'seeked',
          () => {
            clearTimeout(fallback);
            resolve();
          },
          { once: true }
        );
        try {
          video.currentTime = 0.001;
        } catch {
          clearTimeout(fallback);
          resolve();
        }
      });
    }
  } catch (err) {
    cleanupVideo();
    throw err;
  }

  const w = video.videoWidth || 640;
  const h = video.videoHeight || 360;

  const stages: StageResult[] = [
    {
      stage: 'Metadata scrub',
      detail: 'Fresh re-encode drops SEI messages and container metadata',
      accepted: true,
    },
  ];

  // Calibrate on the first frame: same ladder as images (video keeps the
  // script's filter chain — crop + rescale, no rotation — plus grain & gamma).
  const refCanvas = document.createElement('canvas');
  refCanvas.width = w;
  refCanvas.height = h;
  refCanvas.getContext('2d')!.drawImage(video, 0, 0);
  const refData = imageDataOf(refCanvas).data;

  const videoParams: StripParams = { ...params, rotationDeg: 0 };
  const geom = runGeometricStage(video, w, h, videoParams, refData);
  stages.push({
    stage: 'Geometric resample',
    detail: geom.accepted
      ? `Every frame: center crop ${Math.round(geom.params.cropFraction * 100)}% → rescale to original size`
      : `Rolled back — below the ${PSNR_FLOOR} dB floor even after a gentler retry`,
    psnr: geom.psnr,
    accepted: geom.accepted,
  });

  const grain = runGrainStage(geom.accepted ? geom.canvas : refCanvas, videoParams, refData);
  stages.push({
    stage: 'Grain & gamma',
    detail: grain.accepted
      ? `Every frame: temporal grain σ=${params.noiseSigma} (fresh per frame) + gamma ${params.gamma}`
      : `Rolled back — grain stayed below the ${PSNR_FLOOR} dB floor`,
    psnr: grain.psnr,
    accepted: grain.accepted,
  });

  // Compose the recorded stream: canvas video + original audio when present.
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d')!;
  const canvasStream = outCanvas.captureStream(30);
  let audioTracks: MediaStreamTrack[] = [];
  try {
    const withCapture = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const capture = withCapture.captureStream
      ? withCapture.captureStream()
      : withCapture.mozCaptureStream
        ? withCapture.mozCaptureStream()
        : null;
    if (capture) audioTracks = capture.getAudioTracks();
  } catch {
    audioTracks = [];
  }

  // Pick a supported recorder container matching whether audio tracks exist.
  const mimeCandidates =
    audioTracks.length > 0
      ? [
          'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ]
      : [
          'video/mp4;codecs=avc1.42E01E',
          'video/mp4',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/webm',
        ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const ext = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';

  stages.push({
    stage: 'Audio track',
    detail:
      audioTracks.length > 0
        ? 'Original audio re-muxed into the new encode'
        : 'No audio track found — video-only output',
    accepted: true,
  });

  const combinedStream = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
  const recorder = mimeType
    ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 5_000_000 })
    : new MediaRecorder(combinedStream, { videoBitsPerSecond: 5_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || recorder.mimeType || 'video/webm' }));
  });

  const drawFrame = () => {
    if (video.readyState >= 2) {
      drawGeometricFrame(octx, video, w, h, geom.accepted ? geom.params : videoParams);
      if (grain.accepted) {
        const data = octx.getImageData(0, 0, w, h);
        applyGamma(data.data, params.gamma);
        addGaussianNoise(data.data, params.noiseSigma);
        octx.putImageData(data, 0, 0);
      }
    }
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    onProgress(dur > 0 ? `${Math.min(100, Math.round((video.currentTime / dur) * 100))}%` : 'Recording…');
    if (!video.ended) {
      if (typeof video.requestVideoFrameCallback === 'function') {
        video.requestVideoFrameCallback(drawFrame);
      } else {
        requestAnimationFrame(drawFrame);
      }
    }
  };

  try {
    video.currentTime = 0;
    recorder.start(250);
    try {
      await video.play();
    } catch {
      // Fallback if browser autoplay policy blocks unmuted play()
      video.muted = true;
      await video.play();
    }
    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
      if (typeof video.requestVideoFrameCallback === 'function') {
        video.requestVideoFrameCallback(drawFrame);
      } else {
        requestAnimationFrame(drawFrame);
      }
    });
    recorder.stop();
    const blob = await stopped;
    cleanupVideo();
    if (blob.size === 0) throw new Error('Re-encoding produced an empty file. Try a shorter clip.');
    return { blob, stages, ext };
  } catch (err) {
    cleanupVideo();
    try {
      recorder.stop();
    } catch {
      /* recorder may not be running */
    }
    throw err;
  }
}

// ---------- Component ----------

export function SynthIdRemover({ tool }: { tool: ToolDefinition }) {
  const [file, setFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [intensity, setIntensity] = useState<Intensity>('standard');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [stages, setStages] = useState<StageResult[]>([]);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFileName, setResultFileName] = useState('');
  const [resultSizes, setResultSizes] = useState<{ before: string; after: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((selected: File) => {
    try {
      const type = detectMediaType(selected);
      setError(null);
      setStages([]);
      setResultUrl(null);
      setResultSizes(null);
      setFile(selected);
      setMediaType(type);
      setPreviewUrl(URL.createObjectURL(selected));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unsupported file type.');
    }
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const reset = () => {
    setFile(null);
    setMediaType(null);
    setPreviewUrl(null);
    setStages([]);
    setResultUrl(null);
    setResultSizes(null);
    setError(null);
    setProgressText('');
  };

  const runProcessing = async () => {
    if (!file || !mediaType || isProcessing) return;
    setIsProcessing(true);
    setError(null);
    setStages([]);
    setResultUrl(null);
    setResultSizes(null);
    setProgressText(mediaType === 'video' ? '0%' : '');
    try {
      const params = paramsForIntensity(intensity);
      const base = file.name.replace(/\.[^.]+$/, '') || 'media';
      const result =
        mediaType === 'image'
          ? await processImage(file, params)
          : await processVideo(file, params, (t) => setProgressText(t));
      setStages(result.stages);
      setResultUrl(URL.createObjectURL(result.blob));
      setResultFileName(`${base}-synthid.${result.ext}`);
      setResultSizes({ before: formatBytes(file.size), after: formatBytes(result.blob.size) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Processing failed. Please try another file.');
    } finally {
      setIsProcessing(false);
      setProgressText('');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Upload zone */}
      {!file && (
        <div
          className="card"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            cursor: 'pointer',
            border: isDragOver ? '2px dashed var(--color-accent)' : '2px dashed var(--color-border)',
            backgroundColor: isDragOver ? 'var(--color-accent-light)' : 'var(--color-bg-card)',
            transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelect(f);
              e.target.value = '';
            }}
          />
          <Upload size={36} color="var(--color-accent)" style={{ marginBottom: 12 }} />
          <p style={{ fontSize: 16, fontWeight: 600, margin: '0 0 6px', color: 'var(--color-text)' }}>
            Drop your AI-generated image or video
          </p>
          <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', margin: 0 }}>
            JPEG, PNG, WebP, MP4, MOV, WebM, MKV — processed 100% in your browser
          </p>
        </div>
      )}

      {error && (
        <div
          className="card"
          style={{
            padding: '14px 18px',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            borderLeft: '3px solid #ef4444',
          }}
        >
          <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 13.5, color: 'var(--color-text)' }}>{error}</span>
        </div>
      )}

      {file && (
        <>
          {/* Input preview + controls */}
          <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                {mediaType === 'image' ? (
                  <ImageIcon size={16} color="var(--color-accent)" />
                ) : (
                  <Film size={16} color="var(--color-accent)" />
                )}
                <span
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: 'var(--color-text)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    maxWidth: '60vw',
                  }}
                >
                  {file.name}
                </span>
                <span className="badge" style={{ fontSize: 11 }}>{formatBytes(file.size)}</span>
              </div>
              <button
                type="button"
                className="btn"
                onClick={reset}
                disabled={isProcessing}
                style={{ fontSize: 12.5, padding: '6px 12px' }}
              >
                <RefreshCw size={13} style={{ marginRight: 6 }} />
                Choose another file
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                backgroundColor: 'var(--color-bg-alt)',
                borderRadius: 'var(--radius-sm)',
                padding: 12,
                minHeight: 120,
              }}
            >
              {previewUrl && mediaType === 'image' && (
                <img
                  src={previewUrl}
                  alt={`${file.name} preview`}
                  style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 4 }}
                />
              )}
              {previewUrl && mediaType === 'video' && (
                <video
                  src={previewUrl}
                  controls
                  muted
                  playsInline
                  style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 4 }}
                />
              )}
            </div>

            <div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: 'var(--color-text-muted)',
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Gauge size={14} /> Disruption intensity
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {INTENSITY_OPTIONS.map((opt) => {
                  const active = intensity === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setIntensity(opt.value)}
                      disabled={isProcessing}
                      aria-pressed={active}
                      style={{
                        cursor: isProcessing ? 'default' : 'pointer',
                        flex: '1 1 140px',
                        padding: '10px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: active ? '2px solid var(--color-accent)' : '1px solid var(--color-border)',
                        backgroundColor: active ? 'var(--color-accent-light)' : 'var(--color-bg-card)',
                        color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
                        fontWeight: active ? 700 : 500,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        alignItems: 'center',
                        fontFamily: 'inherit',
                        transition: 'all var(--transition-fast)',
                      }}
                    >
                      <span style={{ fontSize: 14 }}>{opt.label}</span>
                      <span style={{ fontSize: 11.5, opacity: 0.85, textAlign: 'center' }}>{opt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p style={{ fontSize: 12.5, color: 'var(--color-text-muted)', margin: 0, textAlign: 'center' }}>
              {tool.description}
            </p>

            <button
              type="button"
              className="btn btn-primary"
              onClick={runProcessing}
              disabled={isProcessing}
              style={{
                padding: '12px 28px',
                fontSize: 15,
                fontWeight: 600,
                alignSelf: 'center',
                opacity: isProcessing ? 0.7 : 1,
              }}
            >
              <Wand2 size={16} style={{ marginRight: 8 }} />
              {isProcessing
                ? mediaType === 'video'
                  ? `Re-encoding video… ${progressText}`
                  : 'Processing…'
                : 'Strip Synth ID'}
            </button>
            {mediaType === 'video' && isProcessing && (
              <p style={{ fontSize: 12, color: 'var(--color-text-muted)', textAlign: 'center', margin: 0 }}>
                Audio plays aloud during re-encoding — this is normal.
              </p>
            )}
          </div>

          {/* Stage report */}
          {stages.length > 0 && (
            <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  margin: '0 0 4px',
                  color: 'var(--color-text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <CheckCircle2 size={16} color="var(--color-success)" /> Processing report
              </h3>
              {stages.map((s, i) => (
                <div
                  key={`${s.stage}-${i}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--color-bg-alt)',
                  }}
                >
                  {s.accepted ? (
                    <CheckCircle2 size={16} color="var(--color-success)" style={{ flexShrink: 0 }} />
                  ) : (
                    <RefreshCw size={16} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>
                      {i + 1}. {s.stage}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                      {s.detail}
                    </div>
                  </div>
                  {s.psnr !== undefined && (
                    <span
                      className="badge"
                      style={{
                        fontSize: 11,
                        flexShrink: 0,
                        backgroundColor: s.accepted ? 'rgba(16, 185, 129, 0.08)' : 'var(--color-bg-card)',
                        color: s.accepted ? 'var(--color-success)' : 'var(--color-text-muted)',
                        border: '1px solid var(--color-border)',
                      }}
                      title={`PSNR vs original (quality gate floor: ${PSNR_FLOOR} dB)`}
                    >
                      {s.psnr === Infinity ? '∞' : s.psnr.toFixed(1)} dB
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Result */}
          {resultUrl && (
            <ResultPanel
              downloadUrl={resultUrl}
              filename={resultFileName}
              downloadLabel="Download Stripped Media"
              stats={
                resultSizes && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 16,
                      fontSize: 12.5,
                      color: 'var(--color-text-secondary)',
                      flexWrap: 'wrap',
                      justifyContent: 'center',
                    }}
                  >
                    <span>
                      Before: <strong style={{ color: 'var(--color-text)' }}>{resultSizes.before}</strong>
                    </span>
                    <span>
                      After: <strong style={{ color: 'var(--color-text)' }}>{resultSizes.after}</strong>
                    </span>
                    <span>
                      Quality gate: <strong style={{ color: 'var(--color-text)' }}>PSNR ≥ {PSNR_FLOOR} dB</strong>
                    </span>
                  </div>
                )
              }
              preview={
                mediaType === 'image' ? (
                  <img
                    src={resultUrl}
                    alt="Processed result"
                    style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 4 }}
                  />
                ) : (
                  <video
                    src={resultUrl}
                    controls
                    style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 4 }}
                  />
                )
              }
            />
          )}
        </>
      )}
    </div>
  );
}