'use client';

import React, { useState, useRef, useMemo, useCallback } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  Eye,
  EyeOff,
  ClipboardList,
  Briefcase,
} from 'lucide-react';
import { analyzeResume, type AtsCheckStatus } from './atsAnalyzer';

const SAMPLE_RESUME = `Tanvir Ahmed
tanvir.ahmed@example.com | +880 1712-345678 | linkedin.com/in/tanvir | github.com/tanvir

Professional Summary
Full-stack Software Engineer with 5+ years of experience building fast, accessible web applications using React, Next.js, TypeScript, and Node.js.

Work Experience
Senior Frontend Engineer — Acme Corp (Jan 2022 - Present)
- Architected a Next.js and TypeScript design system used across 12 products, reducing UI bugs by 42%.
- Optimized Core Web Vitals and bundle splitting, improving page load speed by 55% for 250k+ monthly users.
- Led a 4-person frontend team and mentored junior engineers on automated testing with Playwright.
- Delivered CI/CD pipelines using Docker and AWS, cutting deployment time from 25 minutes to 4 minutes.

Software Engineer — Beta Labs (Jun 2019 - Dec 2021)
- Built REST API services in Node.js and PostgreSQL handling 10,000+ daily requests with 99.9% uptime.
- Implemented Redis caching layer that reduced database latency by 60% and saved $18,000 annually.
- Collaborated with product and UX designers in Figma to launch 6 customer-facing workflows.

Education
B.Sc. in Computer Science — Dhaka University (2015 - 2019)

Technical Skills
JavaScript, TypeScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, AWS, Tailwind CSS, Git, CI/CD, Playwright, Figma

Projects
- Built an open-source browser utility suite serving 50k+ monthly users with 100% client-side processing.`;

const SAMPLE_JD = `We are hiring a Senior Frontend Engineer with strong hands-on experience in React, Next.js, TypeScript, Tailwind CSS, GraphQL, Docker, AWS, and Playwright.
You will architect scalable web applications, optimize Core Web Vitals performance, collaborate with designers in Figma, and work with PostgreSQL, REST API, and CI/CD pipelines.`;

interface ExtractedDoc {
  text: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt' | 'paste';
  pageCount: number | null;
  hasMultipleColumnsHint: boolean;
}

async function extractPdfText(file: File): Promise<{
  text: string;
  pageCount: number;
  hasMultipleColumnsHint: boolean;
}> {
  const pdfjs = await import('pdfjs-dist');
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const pageTexts: string[] = [];
  let multiColumnRows = 0;
  let totalRows = 0;

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    // Group text items into visual lines by Y coordinate (within ~4pt tolerance)
    const rows = new Map<number, Array<{ x: number; str: string }>>();

    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !rawItem.str.trim()) continue;
      const transform = rawItem.transform as number[];
      const x = transform[4] ?? 0;
      const y = Math.round((transform[5] ?? 0) / 4) * 4;

      if (!rows.has(y)) rows.set(y, []);
      rows.get(y)!.push({ x, str: rawItem.str });
    }

    // Sort lines top-to-bottom (higher PDF Y is higher on page)
    const sortedYs = Array.from(rows.keys()).sort((a, b) => b - a);
    const lines: string[] = [];

    for (const y of sortedYs) {
      const items = rows.get(y)!.sort((a, b) => a.x - b.x);
      totalRows++;

      // Detect significant horizontal gap (> 28% of page width) on same line -> multi-column hint
      for (let i = 1; i < items.length; i++) {
        const gap = items[i].x - items[i - 1].x;
        if (gap > viewport.width * 0.32 && items[i - 1].str.length > 6 && items[i].str.length > 6) {
          multiColumnRows++;
          break;
        }
      }

      lines.push(items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim());
    }

    pageTexts.push(lines.join('\n'));
  }

  const hasMultipleColumnsHint = totalRows >= 10 && multiColumnRows / totalRows >= 0.25;
  return {
    text: pageTexts.join('\n\n').trim(),
    pageCount,
    hasMultipleColumnsHint,
  };
}

async function extractDocxText(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return (result.value || '').trim();
}

function scoreColor(score: number): string {
  if (score >= 82) return '#22C55E';
  if (score >= 65) return '#38BDF8';
  if (score >= 45) return '#F59E0B';
  return '#EF4444';
}

export default function AtsResumeChecker() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [pastedText, setPastedText] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [doc, setDoc] = useState<ExtractedDoc | null>(null);

  const [isParsing, setIsParsing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [checkFilter, setCheckFilter] = useState<'all' | 'issues' | 'passed'>('all');
  const [showRawPreview, setShowRawPreview] = useState(false);
  const [copiedMissing, setCopiedMissing] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const processFile = useCallback(async (file: File) => {
    setError(null);
    const nameLower = file.name.toLowerCase();

    if (file.size > 25 * 1024 * 1024) {
      setError('File is larger than 25 MB. Please upload a standard resume file.');
      return;
    }

    setIsParsing(true);
    try {
      if (nameLower.endsWith('.pdf') || file.type === 'application/pdf') {
        const parsed = await extractPdfText(file);
        setDoc({
          text: parsed.text,
          fileName: file.name,
          fileType: 'pdf',
          pageCount: parsed.pageCount,
          hasMultipleColumnsHint: parsed.hasMultipleColumnsHint,
        });
      } else if (
        nameLower.endsWith('.docx') ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        const text = await extractDocxText(file);
        setDoc({
          text,
          fileName: file.name,
          fileType: 'docx',
          pageCount: null,
          hasMultipleColumnsHint: false,
        });
      } else if (nameLower.endsWith('.txt') || file.type === 'text/plain') {
        const text = (await file.text()).trim();
        setDoc({
          text,
          fileName: file.name,
          fileType: 'txt',
          pageCount: null,
          hasMultipleColumnsHint: false,
        });
      } else {
        setError('Unsupported file type. Please upload a .PDF, .DOCX, or .TXT resume.');
      }
    } catch (err) {
      console.error('ATS parse error:', err);
      setError(
        err instanceof Error
          ? `Could not read file: ${err.message}`
          : 'Could not read this file. Try exporting a fresh PDF/DOCX or pasting the text.'
      );
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleAnalyzePasted = () => {
    setError(null);
    if (pastedText.trim().length < 20) {
      setError('Please paste your resume text (at least a few lines) before analyzing.');
      return;
    }
    setDoc({
      text: pastedText.trim(),
      fileName: 'Pasted Resume',
      fileType: 'paste',
      pageCount: null,
      hasMultipleColumnsHint: false,
    });
  };

  const handleLoadSample = () => {
    setError(null);
    setJobDescription(SAMPLE_JD);
    setPastedText(SAMPLE_RESUME);
    setDoc({
      text: SAMPLE_RESUME,
      fileName: 'Sample_Frontend_Resume.pdf',
      fileType: 'pdf',
      pageCount: 1,
      hasMultipleColumnsHint: false,
    });
  };

  const handleReset = () => {
    setDoc(null);
    setError(null);
    setShowRawPreview(false);
    setCheckFilter('all');
  };

  const report = useMemo(() => {
    if (!doc) return null;
    return analyzeResume({
      text: doc.text,
      jobDescription,
      fileName: doc.fileName,
      fileType: doc.fileType,
      pageCount: doc.pageCount,
      hasMultipleColumnsHint: doc.hasMultipleColumnsHint,
    });
  }, [doc, jobDescription]);

  const filteredChecks = useMemo(() => {
    if (!report) return [];
    if (checkFilter === 'issues') return report.checks.filter((c) => c.status !== 'pass');
    if (checkFilter === 'passed') return report.checks.filter((c) => c.status === 'pass');
    return report.checks;
  }, [report, checkFilter]);

  const copyMissingKeywords = async () => {
    if (!report || report.jdMatch.missingKeywords.length === 0) return;
    await navigator.clipboard.writeText(report.jdMatch.missingKeywords.join(', '));
    setCopiedMissing(true);
    setTimeout(() => setCopiedMissing(false), 1800);
  };

  const copySummaryReport = async () => {
    if (!report || !doc) return;
    const lines = [
      `ATS Resume Score: ${report.overallScore}/100 (${report.grade})`,
      `File: ${doc.fileName} (${report.stats.wordCount} words)`,
      '',
      'Category Breakdown:',
      ...report.categoryScores.map((c) => `- ${c.label}: ${c.score}/${c.max}`),
      '',
      ...(report.jdMatch.hasJd
        ? [
            `JD Keyword Match: ${report.jdMatch.matchPercent}% (${report.jdMatch.matchedKeywords.length}/${report.jdMatch.totalJdKeywords})`,
            `Missing Keywords: ${report.jdMatch.missingKeywords.join(', ') || 'None'}`,
            '',
          ]
        : []),
      'Issues & Recommendations:',
      ...report.checks
        .filter((c) => c.status !== 'pass')
        .map((c) => `- [${c.status.toUpperCase()}] ${c.title}: ${c.tip || c.detail}`),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 1800);
  };

  const renderStatusIcon = (status: AtsCheckStatus) => {
    if (status === 'pass') return <CheckCircle2 size={18} color="#22C55E" style={{ flexShrink: 0, marginTop: 1 }} />;
    if (status === 'warn') return <AlertTriangle size={18} color="#F59E0B" style={{ flexShrink: 0, marginTop: 1 }} />;
    return <XCircle size={18} color="#EF4444" style={{ flexShrink: 0, marginTop: 1 }} />;
  };

  // ─── INPUT STATE (No resume analyzed yet) ────────────────────
  if (!doc || !report) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Mode Switcher + Sample Button */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              padding: 4,
              borderRadius: '12px',
              backgroundColor: 'var(--color-bg-card)',
              border: '1px solid var(--color-border)',
              gap: 4,
            }}
          >
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              style={{
                padding: '7px 14px',
                borderRadius: '9px',
                border: 'none',
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: 600,
                backgroundColor: inputMode === 'upload' ? 'var(--color-text)' : 'transparent',
                color: inputMode === 'upload' ? 'var(--color-bg)' : 'var(--color-text-secondary)',
                transition: 'all 0.15s ease',
              }}
            >
              Upload Resume
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              style={{
                padding: '7px 14px',
                borderRadius: '9px',
                border: 'none',
                cursor: 'pointer',
                fontSize: 13.5,
                fontWeight: 600,
                backgroundColor: inputMode === 'paste' ? 'var(--color-text)' : 'transparent',
                color: inputMode === 'paste' ? 'var(--color-bg)' : 'var(--color-text-secondary)',
                transition: 'all 0.15s ease',
              }}
            >
              Paste Text
            </button>
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            className="btn btn-secondary btn-sm"
            style={{ gap: 6 }}
          >
            <Sparkles size={14} />
            Try Sample Resume
          </button>
        </div>

        {/* Upload OR Paste Box */}
        {inputMode === 'upload' ? (
          <div
            className={`drop-zone ${isDragOver ? 'drag-over' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                backgroundColor: 'var(--color-accent-light)',
                color: 'var(--color-accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Upload size={25} />
            </div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-text)' }}>
                {isParsing ? 'Reading resume locally...' : 'Drop your resume here or click to browse'}
              </div>
              <p style={{ marginTop: 6, fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
                Supports PDF, DOCX &amp; TXT &middot; 100% private in your browser
              </p>
            </div>
            <button type="button" className="btn" style={{ pointerEvents: 'none' }}>
              {isParsing ? 'Analyzing...' : 'Choose Resume File'}
            </button>
          </div>
        ) : (
          <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label htmlFor="ats-paste-resume" className="label" style={{ margin: 0, fontWeight: 600 }}>
              Paste Resume Content
            </label>
            <textarea
              id="ats-paste-resume"
              className="input textarea"
              rows={9}
              placeholder="Paste your full resume text here..."
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={handleAnalyzePasted} className="btn btn-primary">
                Check ATS Score
              </button>
            </div>
          </div>
        )}

        {/* Optional Job Description Box */}
        <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <label
              htmlFor="ats-jd-input"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 14,
                fontWeight: 700,
                color: 'var(--color-text)',
                margin: 0,
              }}
            >
              <Briefcase size={16} color="var(--color-accent)" />
              Target Job Description <span style={{ fontWeight: 500, color: 'var(--color-text-muted)' }}>(Optional — unlocks keyword match)</span>
            </label>
            {jobDescription && (
              <button
                type="button"
                onClick={() => setJobDescription('')}
                className="btn btn-ghost btn-sm"
              >
                Clear JD
              </button>
            )}
          </div>
          <textarea
            id="ats-jd-input"
            className="input"
            rows={4}
            placeholder="Paste the job description here to compare required skills & keywords against your resume..."
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            style={{ resize: 'vertical', lineHeight: 1.55 }}
          />
        </div>

        {error && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: '12px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: 'var(--color-error)',
              fontSize: 13.5,
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}
      </div>
    );
  }

  // ─── REPORT DASHBOARD STATE ──────────────────────────────────
  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - report.overallScore / 100);
  const accentStroke = scoreColor(report.overallScore);
  const issuesCount = report.checks.filter((c) => c.status !== 'pass').length;
  const passedCount = report.checks.filter((c) => c.status === 'pass').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Action Bar */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <FileText size={18} color="var(--color-accent)" style={{ flexShrink: 0 }} />
          <span
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: 'var(--color-text)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {doc.fileName}
          </span>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
            {report.stats.wordCount} words{report.stats.pageCount ? ` · ${report.stats.pageCount} pg` : ''}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={copySummaryReport} className="btn btn-secondary btn-sm">
            {copiedReport ? <Check size={14} /> : <Copy size={14} />}
            {copiedReport ? 'Copied' : 'Copy Report'}
          </button>
          <button type="button" onClick={handleReset} className="btn btn-secondary btn-sm">
            <RotateCcw size={14} />
            Check Another
          </button>
        </div>
      </div>

      {/* Main Score Overview Card */}
      <div
        className="card"
        style={{
          padding: 'clamp(20px, 3vw, 28px)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: 28,
          alignItems: 'center',
        }}
      >
        {/* Left: Circular Score Gauge + Stats */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 128, height: 128, flexShrink: 0 }}>
            <svg width="128" height="128" viewBox="0 0 128 128" style={{ transform: 'rotate(-90deg)' }}>
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke="var(--color-border)"
                strokeWidth="10"
              />
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                fill="none"
                stroke={accentStroke}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span style={{ fontSize: 30, fontWeight: 800, lineHeight: 1, color: 'var(--color-text)' }}>
                {report.overallScore}
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)', marginTop: 3 }}>out of 100</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                width: 'fit-content',
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: 12.5,
                fontWeight: 700,
                color: accentStroke,
                backgroundColor: `${accentStroke}1F`,
                border: `1px solid ${accentStroke}4D`,
              }}
            >
              {report.grade}
            </span>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--color-text)' }}>
              ATS Compatibility Score
            </h2>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13, color: 'var(--color-text-secondary)' }}>
              <span>
                <strong style={{ color: 'var(--color-text)' }}>{report.stats.metricsCount}</strong> metrics
              </span>
              <span>
                <strong style={{ color: 'var(--color-text)' }}>{report.stats.actionVerbsCount}</strong> action verbs
              </span>
              <span>
                <strong style={{ color: 'var(--color-text)' }}>{report.stats.bulletCount}</strong> bullets
              </span>
            </div>
          </div>
        </div>

        {/* Right: 4 Category Progress Bars */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {report.categoryScores.map((cat) => {
            const pct = Math.round((cat.score / cat.max) * 100);
            const barColor = scoreColor(pct);
            return (
              <div key={cat.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>{cat.label}</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
                    {cat.score} / {cat.max}
                  </span>
                </div>
                <div
                  style={{
                    width: '100%',
                    height: 8,
                    borderRadius: '999px',
                    backgroundColor: 'var(--color-bg-alt)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: '999px',
                      backgroundColor: barColor,
                      transition: 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Job Description Input + Keyword Match Panel */}
      <div className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Briefcase size={17} color="var(--color-accent)" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-text)' }}>
              Job Description Keyword Match
            </h3>
          </div>
          {report.jdMatch.hasJd && (
            <span
              style={{
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: 12.5,
                fontWeight: 700,
                color: scoreColor(report.jdMatch.matchPercent),
                backgroundColor: `${scoreColor(report.jdMatch.matchPercent)}1F`,
              }}
            >
              {report.jdMatch.matchPercent}% Match ({report.jdMatch.matchedKeywords.length}/{report.jdMatch.totalJdKeywords})
            </span>
          )}
        </div>

        <textarea
          className="input"
          rows={3}
          placeholder="Paste or edit a Job Description here to update keyword match live..."
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          style={{ resize: 'vertical', lineHeight: 1.5 }}
        />

        {report.jdMatch.hasJd && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
              gap: 18,
            }}
          >
            {/* Matched Keywords */}
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#22C55E', marginBottom: 10 }}>
                Matched Keywords ({report.jdMatch.matchedKeywords.length})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {report.jdMatch.matchedKeywords.length === 0 ? (
                  <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>No keywords matched yet.</span>
                ) : (
                  report.jdMatch.matchedKeywords.map((kw) => (
                    <span
                      key={kw}
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(34, 197, 94, 0.14)',
                        border: '1px solid rgba(34, 197, 94, 0.32)',
                        color: '#22C55E',
                      }}
                    >
                      {kw}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Missing Keywords */}
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginBottom: 10,
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#F59E0B' }}>
                  Missing Keywords ({report.jdMatch.missingKeywords.length})
                </span>
                {report.jdMatch.missingKeywords.length > 0 && (
                  <button type="button" onClick={copyMissingKeywords} className="btn btn-ghost btn-sm" style={{ padding: '3px 8px', fontSize: 12 }}>
                    {copiedMissing ? <Check size={12} /> : <Copy size={12} />}
                    {copiedMissing ? 'Copied' : 'Copy missing'}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {report.jdMatch.missingKeywords.length === 0 ? (
                  <span style={{ fontSize: 13, color: '#22C55E' }}>All key terms from the JD are covered!</span>
                ) : (
                  report.jdMatch.missingKeywords.map((kw) => (
                    <span
                      key={kw}
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(245, 158, 11, 0.14)',
                        border: '1px solid rgba(245, 158, 11, 0.32)',
                        color: '#F59E0B',
                      }}
                    >
                      + {kw}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Diagnostic Checklist */}
      <div className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ClipboardList size={17} color="var(--color-accent)" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-text)' }}>
              ATS Diagnostic Checklist
            </h3>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {(
              [
                { id: 'all', label: `All (${report.checks.length})` },
                { id: 'issues', label: `Issues (${issuesCount})` },
                { id: 'passed', label: `Passed (${passedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCheckFilter(tab.id)}
                style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: '1px solid var(--color-border)',
                  backgroundColor: checkFilter === tab.id ? 'var(--color-text)' : 'transparent',
                  color: checkFilter === tab.id ? 'var(--color-bg)' : 'var(--color-text-secondary)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredChecks.map((check) => (
            <div
              key={check.id}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                padding: '14px 16px',
                borderRadius: '14px',
                backgroundColor: 'var(--color-bg-alt)',
                border: '1px solid var(--color-border)',
              }}
            >
              {renderStatusIcon(check.status)}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--color-text)' }}>
                  {check.title}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--color-text-secondary)', marginTop: 3, lineHeight: 1.5 }}>
                  {check.detail}
                </div>
                {check.tip && (
                  <div
                    style={{
                      marginTop: 8,
                      fontSize: 12.5,
                      color: 'var(--color-text)',
                      backgroundColor: 'var(--color-bg-card)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '9px',
                      padding: '7px 11px',
                      lineHeight: 1.45,
                    }}
                  >
                    <strong>Fix:</strong> {check.tip}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collapsible ATS Bot Plain-Text Preview */}
      <div className="card" style={{ padding: '16px 20px' }}>
        <button
          type="button"
          onClick={() => setShowRawPreview((v) => !v)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            color: 'var(--color-text)',
            fontSize: 14.5,
            fontWeight: 700,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {showRawPreview ? <EyeOff size={16} /> : <Eye size={16} />}
            ATS Bot Plain-Text Preview (How parsers read your file)
          </span>
          <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--color-text-muted)' }}>
            {showRawPreview ? 'Hide' : 'Show'}
          </span>
        </button>

        {showRawPreview && (
          <pre
            className="code-block"
            style={{
              marginTop: 14,
              maxHeight: 340,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {doc.text || '(No selectable text could be extracted from this file)'}
          </pre>
        )}
      </div>
    </div>
  );
}
