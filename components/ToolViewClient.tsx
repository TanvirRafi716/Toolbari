'use client';

import React from 'react';
import Link from 'next/link';
import type { ToolDefinition, CategoryDefinition } from '@/config/tools';
import { ToolWorkspace } from '@/components/tools/ToolWorkspace';
import { ToolCard } from '@/components/ToolCard';
import { ToolBentoIllustration } from '@/components/workbench/ToolBentoIllustration';

interface ToolViewClientProps {
  tool: ToolDefinition;
  category?: CategoryDefinition;
  relatedTools: ToolDefinition[];
}

export function ToolViewClient({ tool, category, relatedTools }: ToolViewClientProps) {
  return (
    <div
      className="container-tool"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        paddingBottom: 64,
        paddingTop: 20,
      }}
    >
      {/* Minimal Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          color: 'var(--color-text-muted)',
          flexWrap: 'wrap',
        }}
      >
        <Link href="/" style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>
          Home
        </Link>
        <span style={{ opacity: 0.45 }}>/</span>
        {category && (
          <>
            <Link href={`/categories/${category.slug}`} style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>
              {category.name}
            </Link>
            <span style={{ opacity: 0.45 }}>/</span>
          </>
        )}
        <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>{tool.name}</span>
      </nav>

      {/* Clean, Uncluttered Tool Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 18,
          flexWrap: 'wrap',
          paddingBottom: 16,
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0, flex: '1 1 320px' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '14px',
              backgroundColor: 'var(--color-bg-card)',
              border: '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ToolBentoIllustration tool={tool} size={38} />
          </div>

          <div style={{ minWidth: 0 }}>
            <h1
              style={{
                fontFamily: 'var(--font-heading, Inter, sans-serif)',
                fontSize: 'clamp(1.5rem, 3vw, 2.05rem)',
                fontWeight: 800,
                letterSpacing: '-0.025em',
                margin: '0 0 4px 0',
                lineHeight: 1.18,
                color: 'var(--color-text)',
              }}
            >
              {tool.name}
            </h1>
            <p
              style={{
                fontSize: '14.5px',
                color: 'var(--color-text-secondary)',
                margin: 0,
                lineHeight: 1.45,
              }}
            >
              {tool.description}
            </p>
          </div>
        </div>

        {/* Supported Formats (compact, useful metadata only) */}
        {tool.supportedFormats && tool.supportedFormats.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {tool.supportedFormats.map((fmt) => (
              <span
                key={fmt}
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--color-bg-card)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                {fmt}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Main Interactive Tool Workspace (single clean layer, no double-box clutter) */}
      <section aria-label="Tool Workspace" className="tool-workspace-root" style={{ width: '100%' }}>
        <React.Suspense
          fallback={
            <div
              className="card"
              style={{
                padding: 48,
                textAlign: 'center',
                color: 'var(--color-text-secondary)',
                borderRadius: '18px',
              }}
            >
              Loading workspace...
            </div>
          }
        >
          <ToolWorkspace tool={tool} />
        </React.Suspense>
      </section>

      {/* Related Tools */}
      {relatedTools.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 24 }}>
          <h2
            style={{
              fontFamily: 'var(--font-heading, Inter, sans-serif)',
              fontSize: 18,
              fontWeight: 700,
              margin: 0,
              color: 'var(--color-text)',
              letterSpacing: '-0.015em',
            }}
          >
            Related Tools
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 16,
            }}
          >
            {relatedTools.map((rel) => (
              <ToolCard key={rel.id} tool={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
