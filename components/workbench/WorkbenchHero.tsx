'use client';

import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, ArrowDown, FileText, CheckCircle2, ShieldCheck, Cpu, Zap } from 'lucide-react';

interface WorkbenchHeroProps {
  onOpenCommandPalette?: () => void;
  totalTools?: number;
}

export function WorkbenchHero({ onOpenCommandPalette, totalTools = 84 }: WorkbenchHeroProps) {
  const shouldReduceMotion = useReducedMotion();

  // Looping simulation for live local processing preview
  // 0 = ready, 1 = reading, 2 = optimizing, 3 = complete
  const [demoStage, setDemoStage] = useState<0 | 1 | 2 | 3>(0);
  const [demoProgress, setDemoProgress] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (demoStage === 0) {
      setDemoProgress(0);
      timer = setTimeout(() => setDemoStage(1), 1400);
    } else if (demoStage === 1) {
      setDemoProgress(34);
      timer = setTimeout(() => setDemoStage(2), 1100);
    } else if (demoStage === 2) {
      const interval = setInterval(() => {
        setDemoProgress((p) => {
          if (p >= 95) {
            clearInterval(interval);
            setDemoStage(3);
            return 100;
          }
          return p + 16;
        });
      }, 140);
      return () => clearInterval(interval);
    } else if (demoStage === 3) {
      timer = setTimeout(() => setDemoStage(0), 3400);
    }
    return () => clearTimeout(timer);
  }, [demoStage]);

  const [toolCount, setToolCount] = useState(totalTools);
  useEffect(() => {
    if (shouldReduceMotion) {
      setToolCount(totalTools);
      return;
    }
    let current = Math.max(0, totalTools - 24);
    const interval = setInterval(() => {
      current += 3;
      if (current >= totalTools) {
        setToolCount(totalTools);
        clearInterval(interval);
      } else {
        setToolCount(current);
      }
    }, 28);
    return () => clearInterval(interval);
  }, [totalTools, shouldReduceMotion]);

  const stageLabel =
    demoStage === 0
      ? 'Ready to process'
      : demoStage === 1
        ? 'Reading file locally...'
        : demoStage === 2
          ? 'Compressing in browser...'
          : 'Done — ready to download';

  return (
    <section
      style={{
        position: 'relative',
        paddingTop: 'clamp(24px, 4vw, 44px)',
        paddingBottom: 'clamp(24px, 4vw, 40px)',
      }}
    >
      <div
        style={{
          maxWidth: '1240px',
          margin: '0 auto',
          padding: '0 20px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
          gap: 'clamp(28px, 4.5vw, 56px)',
          alignItems: 'center',
        }}
      >
        {/* Left Column: Clean Modern Headline, Stats & Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
          {/* Crisp Modern Sans-Serif Headline */}
          <motion.h1
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            style={{
              fontFamily: 'var(--font-heading, Inter, sans-serif)',
              fontSize: 'clamp(2.15rem, 4.4vw, 3.45rem)',
              lineHeight: 1.08,
              fontWeight: 800,
              letterSpacing: '-0.035em',
              color: 'var(--color-text)',
              margin: 0,
            }}
          >
            Fast, private tools
            <br />
            <span style={{ color: 'var(--color-text-secondary)' }}>right in your browser.</span>
          </motion.h1>

          {/* Concise Subtitle */}
          <p
            style={{
              fontSize: 'clamp(0.96rem, 1.25vw, 1.08rem)',
              color: 'var(--color-text-secondary)',
              lineHeight: 1.6,
              maxWidth: '510px',
              margin: 0,
            }}
          >
            Compress PDFs, resize images, convert media, and format code directly on your device. No sign-up, no waiting, and zero remote servers.
          </p>

          {/* Actions Row */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginTop: '2px' }}>
            <button
              type="button"
              onClick={onOpenCommandPalette}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                padding: '12px 18px',
                backgroundColor: 'var(--color-text)',
                color: 'var(--color-bg)',
                borderRadius: '13px',
                border: 'none',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
                transition: 'opacity 0.16s ease, transform 0.16s ease',
              }}
              aria-label="Open command search"
            >
              <Search size={16} strokeWidth={2} />
              <span>Search Tools</span>
              <kbd
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  padding: '2px 7px',
                  backgroundColor: 'rgba(128, 128, 128, 0.25)',
                  borderRadius: '6px',
                }}
              >
                Ctrl K
              </kbd>
            </button>

            <a
              href="#tools-grid"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 18px',
                backgroundColor: 'var(--color-bg-card)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                borderRadius: '13px',
                fontWeight: 600,
                fontSize: '14px',
                textDecoration: 'none',
                transition: 'border-color 0.16s ease, background-color 0.16s ease',
              }}
            >
              <span>Explore Utilities</span>
              <ArrowDown size={15} strokeWidth={2} />
            </a>
          </div>

          {/* Compact Rounded Stats Row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '24px',
              paddingTop: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px' }}>
              <span style={{ fontFamily: 'var(--font-heading, Inter, sans-serif)', fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text)' }}>
                {toolCount}+
              </span>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', fontWeight: 500 }}>Tools</span>
            </div>

            <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--color-border)' }} />

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px' }}>
              <span style={{ fontFamily: 'var(--font-heading, Inter, sans-serif)', fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-accent)' }}>
                0
              </span>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', fontWeight: 500 }}>Uploads</span>
            </div>

            <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--color-border)' }} />

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px' }}>
              <span style={{ fontFamily: 'var(--font-heading, Inter, sans-serif)', fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-text)' }}>
                100%
              </span>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', fontWeight: 500 }}>Local RAM</span>
            </div>
          </div>
        </div>

        {/* Right Column: Bento-Styled Live Local Preview Card */}
        <motion.div
          initial={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          style={{
            width: '100%',
            maxWidth: '500px',
            justifySelf: 'end',
          }}
        >
          <div
            style={{
              background: 'var(--bento-cat-pdf)',
              border: '1px solid var(--bento-border-pdf)',
              borderRadius: '22px',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            {/* Card Top Bar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: demoStage === 3 ? 'var(--color-success)' : 'var(--color-accent)',
                  }}
                />
                <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)' }}>
                  PDF Compressor
                </span>
              </div>
              <span
                style={{
                  fontSize: '11.5px',
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--bento-arrow-bg)',
                  border: '1px solid var(--bento-arrow-border)',
                  color: 'var(--color-success)',
                }}
              >
                0 KB Sent
              </span>
            </div>

            {/* Inner File Preview Box */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '14px 16px',
                borderRadius: '15px',
                backgroundColor: 'var(--color-bg-card)',
                border: '1px solid var(--color-border)',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    backgroundColor: 'var(--color-accent-light)',
                    color: 'var(--color-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {demoStage === 3 ? <CheckCircle2 size={20} color="var(--color-success)" /> : <FileText size={20} />}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 700,
                      color: 'var(--color-text)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    presentation_q3.pdf
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                    PDF Document &middot; 8 pages
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: 800,
                    color: demoStage === 3 ? 'var(--color-success)' : 'var(--color-text)',
                  }}
                >
                  {demoStage === 3 ? '680 KB' : '2.4 MB'}
                </div>
                {demoStage === 3 && (
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: '2px',
                      fontSize: '11px',
                      fontWeight: 700,
                      color: 'var(--color-success)',
                      backgroundColor: 'rgba(34, 197, 94, 0.14)',
                      padding: '1px 7px',
                      borderRadius: '999px',
                    }}
                  >
                    -72% smaller
                  </span>
                )}
              </div>
            </div>

            {/* Clean Progress Bar */}
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '12.5px',
                  fontWeight: 500,
                  color: 'var(--bento-desc)',
                  marginBottom: '8px',
                }}
              >
                <span>{stageLabel}</span>
                <span style={{ fontWeight: 700, color: 'var(--color-text)' }}>{demoProgress}%</span>
              </div>

              <div
                style={{
                  width: '100%',
                  height: '7px',
                  backgroundColor: 'var(--bento-arrow-bg)',
                  borderRadius: '999px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${demoProgress}%`,
                    borderRadius: '999px',
                    backgroundColor: demoStage === 3 ? 'var(--color-success)' : 'var(--color-accent)',
                    transition: 'width 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </div>
            </div>

            {/* Clean Bottom Trust Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--bento-desc)',
                  backgroundColor: 'var(--bento-arrow-bg)',
                  border: '1px solid var(--bento-arrow-border)',
                  padding: '5px 10px',
                  borderRadius: '999px',
                }}
              >
                <ShieldCheck size={13} />
                Private Sandbox
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--bento-desc)',
                  backgroundColor: 'var(--bento-arrow-bg)',
                  border: '1px solid var(--bento-arrow-border)',
                  padding: '5px 10px',
                  borderRadius: '999px',
                }}
              >
                <Cpu size={13} />
                Local RAM
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: 'var(--bento-desc)',
                  backgroundColor: 'var(--bento-arrow-bg)',
                  border: '1px solid var(--bento-arrow-border)',
                  padding: '5px 10px',
                  borderRadius: '999px',
                }}
              >
                <Zap size={13} />
                Instant
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
