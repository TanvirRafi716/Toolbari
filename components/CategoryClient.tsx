'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import type { CategoryDefinition, ToolDefinition } from '@/config/tools';
import { ToolCard } from '@/components/ToolCard';

interface CategoryClientProps {
  category: CategoryDefinition;
  tools: ToolDefinition[];
}

export function CategoryClient({ category, tools }: CategoryClientProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTools = useMemo(() => {
    if (!searchQuery.trim()) return tools;
    const q = searchQuery.toLowerCase().trim();
    return tools.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [tools, searchQuery]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, paddingBottom: 64, paddingTop: 20 }}>
      {/* Minimal Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 13,
          color: 'var(--color-text-muted)',
        }}
      >
        <Link href="/" style={{ color: 'var(--color-text-secondary)', textDecoration: 'none' }}>
          Home
        </Link>
        <span style={{ opacity: 0.45 }}>/</span>
        <span style={{ color: 'var(--color-text)', fontWeight: 600 }}>{category.name}</span>
      </nav>

      {/* Clean Compact Header Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 20,
          flexWrap: 'wrap',
          paddingBottom: 20,
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <h1
              style={{
                fontFamily: 'var(--font-heading, Inter, sans-serif)',
                fontSize: 'clamp(1.65rem, 3.2vw, 2.25rem)',
                fontWeight: 800,
                margin: 0,
                color: 'var(--color-text)',
                letterSpacing: '-0.03em',
                lineHeight: 1.15,
              }}
            >
              {category.name}
            </h1>
            <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--color-text-muted)' }}>
              {filteredTools.length} tools
            </span>
          </div>
          <p
            style={{
              fontSize: 14.5,
              color: 'var(--color-text-secondary)',
              margin: '6px 0 0 0',
              maxWidth: 620,
              lineHeight: 1.5,
            }}
          >
            {category.description}
          </p>
        </div>

        {/* Sleek Inline Filter Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '9px 12px 9px 14px',
            backgroundColor: 'var(--color-bg-card)',
            border: '1px solid var(--color-border)',
            borderRadius: '12px',
            width: 'min(320px, 100%)',
          }}
        >
          <Search size={16} strokeWidth={1.8} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
          <input
            type="text"
            placeholder={`Filter ${category.name.toLowerCase()}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={`Filter ${category.name}`}
            style={{
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: 13.5,
              color: 'var(--color-text)',
              width: '100%',
              minWidth: 0,
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              style={{
                border: 'none',
                background: 'var(--color-bg-alt)',
                color: 'var(--color-text-secondary)',
                borderRadius: '999px',
                width: 22,
                height: 22,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Bento Tool Grid (immediately visible above the fold) */}
      {filteredTools.length === 0 ? (
        <div
          style={{
            padding: '48px 24px',
            textAlign: 'center',
            backgroundColor: 'var(--color-bg-card)',
            border: '1px solid var(--color-border)',
            borderRadius: '20px',
          }}
        >
          <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: 14 }}>
            No tools match &ldquo;{searchQuery}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="bento-tools-grid">
          {filteredTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      )}
    </div>
  );
}
