'use client';

import React from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import type { ToolCategory, ToolDefinition } from '@/config/tools';
import { ToolBentoIllustration } from './ToolBentoIllustration';

interface ToolWorkbenchCardProps {
  tool: ToolDefinition;
  isFeatured?: boolean;
}

const CATEGORY_BG_VAR: Record<ToolCategory, string> = {
  image: 'var(--bento-cat-image)',
  'svg-design': 'var(--bento-cat-svg-design)',
  pdf: 'var(--bento-cat-pdf)',
  developer: 'var(--bento-cat-developer)',
  'video-audio': 'var(--bento-cat-video-audio)',
  text: 'var(--bento-cat-text)',
};

const CATEGORY_BORDER_VAR: Record<ToolCategory, string> = {
  image: 'var(--bento-border-image)',
  'svg-design': 'var(--bento-border-svg-design)',
  pdf: 'var(--bento-border-pdf)',
  developer: 'var(--bento-border-developer)',
  'video-audio': 'var(--bento-border-video-audio)',
  text: 'var(--bento-border-text)',
};

export function ToolWorkbenchCard({ tool, isFeatured = false }: ToolWorkbenchCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const cardBg = CATEGORY_BG_VAR[tool.category] || 'var(--bento-cat-developer)';
  const cardBorder = CATEGORY_BORDER_VAR[tool.category] || 'var(--bento-border-developer)';

  return (
    <motion.div
      layout={shouldReduceMotion ? undefined : 'position'}
      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={`tool-workbench-card-wrapper ${isFeatured ? 'featured' : ''}`}
      style={{
        gridColumn: isFeatured ? 'span 2' : 'span 1',
      }}
    >
      <Link
        href={`/tools/${tool.slug}`}
        className="tool-workbench-card-link"
        style={{
          textDecoration: 'none',
          color: 'inherit',
          display: 'block',
          height: '100%',
          borderRadius: '20px',
        }}
      >
        <div
          className="bento-card-surface"
          style={{
            position: 'relative',
            background: cardBg,
            border: `1px solid ${cardBorder}`,
            borderRadius: '20px',
            padding: isFeatured ? '26px 28px' : '22px 22px 24px 22px',
            height: '100%',
            minHeight: '205px',
            display: 'flex',
            flexDirection: isFeatured ? 'row' : 'column',
            alignItems: isFeatured ? 'center' : 'stretch',
            justifyContent: 'space-between',
            gap: isFeatured ? '20px' : '16px',
            overflow: 'hidden',
          }}
        >
          {/* Top-right circular arrow button */}
          <div
            className="bento-card-arrow"
            style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              width: '32px',
              height: '32px',
              borderRadius: '999px',
              backgroundColor: 'var(--bento-arrow-bg)',
              border: '1px solid var(--bento-arrow-border)',
              color: 'var(--bento-arrow-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
              zIndex: 2,
            }}
          >
            <ArrowUpRight size={15} strokeWidth={2} />
          </div>

          {isFeatured ? (
            <>
              {/* Featured 2-col layout: Text left, large illustration right */}
              <div style={{ flex: '1 1 55%', minWidth: 0, paddingRight: '8px' }}>
                <h3
                  style={{
                    fontFamily: 'var(--font-heading, Inter, sans-serif)',
                    fontSize: 'clamp(1.25rem, 2.2vw, 1.55rem)',
                    fontWeight: 800,
                    color: 'var(--color-text)',
                    margin: '0 0 8px 0',
                    lineHeight: 1.2,
                    letterSpacing: '-0.025em',
                    wordBreak: 'break-word',
                  }}
                >
                  {tool.name}
                </h3>
                <p
                  style={{
                    fontSize: '13.5px',
                    color: 'var(--bento-desc)',
                    lineHeight: 1.5,
                    margin: 0,
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {tool.description}
                </p>
              </div>

              <div
                style={{
                  flex: '0 0 auto',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingRight: '18px',
                }}
              >
                <ToolBentoIllustration tool={tool} size={104} />
              </div>
            </>
          ) : (
            <>
              {/* Standard 1-col layout: Illustration top-left, text bottom */}
              <div style={{ paddingTop: '4px', paddingRight: '38px' }}>
                <ToolBentoIllustration tool={tool} size={56} />
              </div>

              <div style={{ marginTop: 'auto', minWidth: 0 }}>
                <h3
                  style={{
                    fontFamily: 'var(--font-heading, Inter, sans-serif)',
                    fontSize: '15.5px',
                    fontWeight: 700,
                    color: 'var(--color-text)',
                    margin: '0 0 6px 0',
                    lineHeight: 1.3,
                    letterSpacing: '-0.015em',
                    wordBreak: 'break-word',
                  }}
                >
                  {tool.name}
                </h3>
                <p
                  style={{
                    fontSize: '12.5px',
                    color: 'var(--bento-desc)',
                    lineHeight: 1.48,
                    margin: 0,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {tool.description}
                </p>
              </div>
            </>
          )}
        </div>
      </Link>
    </motion.div>
  );
}
