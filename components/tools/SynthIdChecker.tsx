'use client';

import React, { useEffect, useRef, useState } from 'react';
import exifr from 'exifr';
import { Activity, AlertTriangle, CheckCircle2, FileSearch, Info, ShieldAlert, Upload } from 'lucide-react';
import { inspectMedia } from './inspectMedia';
import {
  analyzeSpectrum2D,
  extractProvenance,
  summarizeAttribution,
  type AttributionSummary,
  type ProvenanceReport,
  type SpectralAnalysis,
} from './synthIdCheck';

interface CheckResult {
  fileName: string;
  fileSize: number;
  width: number;
  height: number;
  isVideo: boolean;
  previewUrl: string;
  cameraLabel: string | null;
  provenance: ProvenanceReport;
  spectral: SpectralAnalysis | null;
  attribution: AttributionSummary;
}

const FFT_SIZE = 256;

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

async function extractCenterLuma(file: File, isVideo: boolean): Promise<{ luma: Float32Array; width: number; height: number }> {
  const canvas = document.createElement('canvas');
  canvas.width = FFT_SIZE;
  canvas.height = FFT_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  if (isVideo) {
    const url = URL.createObjectURL(file);
    try {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = url;
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error('Could not decode video frame.'));
      });
      const vw = video.videoWidth || FFT_SIZE;
      const vh = video.videoHeight || FFT_SIZE;
      const side = Math.min(vw, vh);
      const sx = Math.max(0, Math.floor((vw - side) / 2));
      const sy = Math.max(0, Math.floor((vh - side) / 2));
      ctx.drawImage(video, sx, sy, side, side, 0, 0, FFT_SIZE, FFT_SIZE);
      const imgData = ctx.getImageData(0, 0, FFT_SIZE, FFT_SIZE).data;
      const luma = new Float32Array(FFT_SIZE * FFT_SIZE);
      for (let i = 0; i < luma.length; i++) {
        const o = i * 4;
        luma[i] = 0.299 * imgData[o] + 0.587 * imgData[o + 1] + 0.114 * imgData[o + 2];
      }
      return { luma, width: vw, height: vh };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const bitmap = await createImageBitmap(file);
  try {
    const iw = bitmap.width;
    const ih = bitmap.height;
    const side = Math.min(iw, ih);
    const sx = Math.max(0, Math.floor((iw - side) / 2));
    const sy = Math.max(0, Math.floor((ih - side) / 2));
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, FFT_SIZE, FFT_SIZE);
    const imgData = ctx.getImageData(0, 0, FFT_SIZE, FFT_SIZE).data;
    const luma = new Float32Array(FFT_SIZE * FFT_SIZE);
    for (let i = 0; i < luma.length; i++) {
      const o = i * 4;
      luma[i] = 0.299 * imgData[o] + 0.587 * imgData[o + 1] + 0.114 * imgData[o + 2];
    }
    return { luma, width: iw, height: ih };
  } finally {
    bitmap.close();
  }
}

export default function SynthIdChecker() {
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const spectrumRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    };
  }, [result]);

  useEffect(() => {
    if (!result?.spectral || !spectrumRef.current) return;
    const canvas = spectrumRef.current;
    canvas.width = result.spectral.size;
    canvas.height = result.spectral.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imageData = ctx.createImageData(result.spectral.size, result.spectral.size);
    imageData.data.set(result.spectral.spectrumRgba);
    ctx.putImageData(imageData, 0, 0);
  }, [result]);

  async function runCheck(file: File) {
    setError('');
    if (file.size > 100_000_000) {
      setError('File is too large. Choose an image or video up to 100 MB.');
      return;
    }

    setBusy(true);
    try {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name);
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);

      let baseInspection;
      try {
        baseInspection = inspectMedia(bytes);
      } catch {
        baseInspection = undefined;
      }
      const provenance = extractProvenance(bytes, baseInspection);

      let cameraLabel: string | null = null;
      if (!isVideo) {
        try {
          const exif = await exifr.parse(buffer, ['Make', 'Model', 'Software']);
          if (exif?.Make || exif?.Model) {
            cameraLabel = [exif.Make, exif.Model].filter(Boolean).join(' ').trim();
          }
        } catch {
          // EXIF optional
        }
      }

      let spectral: SpectralAnalysis | null = null;
      let width = 0;
      let height = 0;
      try {
        const frame = await extractCenterLuma(file, isVideo);
        width = frame.width;
        height = frame.height;
        spectral = analyzeSpectrum2D(frame.luma, FFT_SIZE);
      } catch {
        spectral = null;
      }

      const attribution = summarizeAttribution(provenance, spectral, cameraLabel);
      const previewUrl = URL.createObjectURL(file);

      setResult(prev => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return {
          fileName: file.name,
          fileSize: file.size,
          width,
          height,
          isVideo,
          previewUrl,
          cameraLabel,
          provenance,
          spectral,
          attribution,
        };
      });
    } catch {
      setError('Could not inspect this file. Try a standard JPG, PNG, WebP, MP4, MOV, or WebM file.');
    } finally {
      setBusy(false);
    }
  }

  const spectralBadgeStyle = (level: SpectralAnalysis['level']): React.CSSProperties => {
    if (level === 'elevated') {
      return { backgroundColor: 'rgba(249, 115, 22, 0.14)', color: '#ea580c', border: '1px solid rgba(249, 115, 22, 0.35)' };
    }
    if (level === 'mild') {
      return { backgroundColor: 'rgba(234, 179, 8, 0.14)', color: '#a16207', border: '1px solid rgba(234, 179, 8, 0.35)' };
    }
    return { backgroundColor: 'rgba(16, 185, 129, 0.12)', color: 'var(--color-success, #059669)', border: '1px solid rgba(16, 185, 129, 0.3)' };
  };

  return (
    <section aria-label="SynthID and AI Provenance Checker" style={{ maxWidth: 880, margin: '0 auto', display: 'grid', gap: 20 }}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => !busy && fileInputRef.current?.click()}
        onKeyDown={e => {
          if ((e.key === 'Enter' || e.key === ' ') && !busy) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={e => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f && !busy) void runCheck(f);
        }}
        style={{
          display: 'grid',
          justifyItems: 'center',
          gap: 10,
          textAlign: 'center',
          padding: '32px 20px',
          cursor: busy ? 'wait' : 'pointer',
          border: `1.5px dashed ${dragOver ? 'var(--color-accent)' : 'var(--color-border-hover)'}`,
          borderRadius: 'var(--radius-lg)',
          backgroundColor: dragOver ? 'var(--color-accent-light)' : 'var(--color-bg-card, transparent)',
          transition: 'border-color 0.15s ease, background-color 0.15s ease',
        }}
      >
        <Upload size={30} color="var(--color-accent-text, var(--color-accent))" aria-hidden />
        <div style={{ fontWeight: 700, fontSize: 18 }}>
          {busy ? 'Analyzing metadata & 2D FFT spectrum…' : 'Drop an image or video to inspect'}
        </div>
        <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          JPG, PNG, WebP, MP4, MOV, WebM · Up to 100 MB · 100% local in your browser
        </div>
        <input
          ref={fileInputRef}
          type="file"
          hidden
          disabled={busy}
          accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm"
          onChange={e => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void runCheck(f);
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-error)',
            color: 'var(--color-error)',
            fontSize: 14,
          }}
        >
          <AlertTriangle size={18} aria-hidden />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Verdict Summary */}
          <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {result.attribution.confidence === 'metadata-verified' ? (
                  <ShieldAlert size={22} color="#ea580c" aria-hidden />
                ) : result.spectral?.level === 'elevated' ? (
                  <Activity size={22} color="#ea580c" aria-hidden />
                ) : (
                  <CheckCircle2 size={22} color="var(--color-success, #059669)" aria-hidden />
                )}
                <div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Detected Origin & Signal
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 17 }}>{result.attribution.likelyOrigin}</div>
                </div>
              </div>

              {result.spectral && (
                <span
                  style={{
                    ...spectralBadgeStyle(result.spectral.level),
                    padding: '4px 12px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  2D FFT:{' '}
                  {result.spectral.level === 'elevated'
                    ? 'Elevated periodic peaks'
                    : result.spectral.level === 'mild'
                      ? 'Mild spectral anomaly'
                      : 'No unusual periodic peaks'}
                </span>
              )}
            </div>

            <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
              {result.attribution.summary}
            </p>
          </div>

          {/* Side-by-side Preview + 2D FFT Spectrum */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            <div className="card" style={{ padding: 16, display: 'grid', gap: 10, alignContent: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
                <span>Input {result.isVideo ? 'Video' : 'Image'}</span>
                <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400 }}>
                  {result.width > 0 ? `${result.width}×${result.height} · ` : ''}
                  {formatBytes(result.fileSize)}
                </span>
              </div>
              {result.isVideo ? (
                <video
                  src={result.previewUrl}
                  controls
                  muted
                  style={{ width: '100%', maxHeight: 260, borderRadius: 8, background: '#000', objectFit: 'contain' }}
                />
              ) : (
                <img
                  src={result.previewUrl}
                  alt={result.fileName}
                  style={{ width: '100%', maxHeight: 260, borderRadius: 8, objectFit: 'contain', background: 'var(--color-bg-subtle, #111)' }}
                />
              )}
            </div>

            <div className="card" style={{ padding: 16, display: 'grid', gap: 10, alignContent: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}>
                <span>2D FFT Frequency Spectrum</span>
                <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400 }}>
                  {result.isVideo ? 'First frame · ' : ''}256×256 center
                </span>
              </div>
              {result.spectral ? (
                <>
                  <canvas
                    ref={spectrumRef}
                    style={{ width: '100%', maxHeight: 260, aspectRatio: '1 / 1', borderRadius: 8, imageRendering: 'pixelated', background: '#0b101d' }}
                  />
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
                    Orange dots highlight narrowband spikes (z ≥ 4.4) above the radial frequency baseline.
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', padding: '24px 0' }}>
                  Browser could not decode pixels for 2D FFT analysis.
                </div>
              )}
            </div>
          </div>

          {/* Structured Evidence Table */}
          <div className="card" style={{ padding: 20, display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, marginBottom: 4 }}>
              <FileSearch size={18} aria-hidden />
              <span>Provenance & Signal Breakdown</span>
            </div>
            <dl style={{ margin: 0 }}>
              {[
                ['File & Format', `${result.fileName} (${result.provenance.format})`],
                ['Generator Signatures', result.provenance.generators.join(', ') || 'None found in metadata'],
                ['C2PA Content Credentials', result.provenance.credentials ? 'Marker found (signature not cryptographically validated)' : 'Not found'],
                ['IPTC DigitalSourceType', result.provenance.digitalSourceType || 'Not declared'],
                ['Camera EXIF', result.cameraLabel || 'None found'],
                ['Raw AI Metadata Hints', result.provenance.aiHints.join(', ') || 'None'],
                ...(result.spectral
                  ? [
                      ['FFT Narrowband Peaks (z ≥ 4.4)', String(result.spectral.peakCount)],
                      ['Max Spectral Z-Score', String(result.spectral.maxZScore)],
                      ['High-Frequency Energy Ratio', `${(result.spectral.highFreqRatio * 100).toFixed(1)}%`],
                    ]
                  : []),
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingBlock: 10,
                    borderBottom: '1px solid var(--color-border)',
                    fontSize: 14,
                  }}
                >
                  <dt style={{ color: 'var(--color-text-secondary)' }}>{label}</dt>
                  <dd style={{ margin: 0, fontWeight: 600, textAlign: 'right', overflowWrap: 'anywhere' }}>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {/* Honest Technical Boundary Note */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 10,
          padding: '14px 16px',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          fontSize: 13,
          color: 'var(--color-text-secondary)',
          lineHeight: 1.55,
        }}
      >
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
        <div>
          <strong>Scope & limits:</strong> Metadata checks (C2PA, IPTC, EXIF, PNG chunks) identify exact generators only when tags remain intact.
          2D FFT detects frequency-domain anomalies heuristically—it cannot cryptographically verify Google&apos;s proprietary SynthID key. For official SynthID verification, check the image directly in Google Gemini or Google Search &ldquo;About this image&rdquo;.
        </div>
      </div>
    </section>
  );
}
