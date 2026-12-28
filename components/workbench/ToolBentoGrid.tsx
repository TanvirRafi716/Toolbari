'use client';

import React, { useState, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { tools } from '@/config/tools';
import { ToolWorkbenchCard } from './ToolWorkbenchCard';
import { CategoryTabs } from './CategoryTabs';

interface ToolBentoGridProps {
  onOpenCommandPalette: () => void;
}

export function ToolBentoGrid({ onOpenCommandPalette }: ToolBentoGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('hot');
  const [searchQuery, setSearchQuery] = useState('');

  // Filtered tools (when typing in search, search across all active tools)
  const filteredTools = useMemo(() => {
    let list = tools.filter((t) => t.status === 'active');
    const trimmed = searchQuery.trim().toLowerCase();

    if (trimmed) {
      return list.filter(
        (t) =>
          t.name.toLowerCase().includes(trimmed) ||
          t.description.toLowerCase().includes(trimmed) ||
          t.keywords.some((k) => k.toLowerCase().includes(trimmed))
      );
    }

    if (selectedCategory === 'hot') {
      list = list.filter((t) => t.isHot === true);
    } else if (selectedCategory !== 'all') {
      list = list.filter((t) => t.category === selectedCategory);
    }
    return list;
  }, [selectedCategory, searchQuery]);

  // Balanced 4-col bento rhythm: index 0 spans 2 cols (Row 1: 2+1+1=4), index 5 spans 2 cols (Row 2: 1+1+2=4)
  const featuredIndices = useMemo(() => {
    if (searchQuery.trim() || filteredTools.length < 6) return new Set<number>();
    return new Set<number>([0, 5]);
  }, [searchQuery, filteredTools.length]);

  const totalActive = useMemo(() => tools.filter((t) => t.status === 'active').length, []);

  return (
    <div id="tools-grid" style={{ display: 'flex', flexDirection: 'column', paddingTop: '12px' }}>
      <div
        style={{
          maxWidth: '1240px',
          margin: '0 auto',
          padding: '0 20px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '22px',
        }}
      >
        {/* Top Row: Clean Search Bar + Tabs */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
              <h2
                style={{
                  fontFamily: 'var(--font-heading, Inter, sans-serif)',
                  fontSize: 'clamp(1.35rem, 2.4vw, 1.75rem)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  color: 'var(--color-text)',
                  margin: 0,
                }}
              >
                Explore Utilities
              </h2>
              <span style={{ fontSize: '13px', color: 'var(--color-text-muted)', fontWeight: 500 }}>
                {filteredTools.length} of {totalActive} tools
              </span>
            </div>

            {/* Rounded Quick Filter Input */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '8px 12px 8px 14px',
                backgroundColor: 'var(--color-bg-card)',
                border: '1px solid var(--color-border)',
                borderRadius: '12px',
                width: 'min(340px, 100%)',
              }}
            >
              <Search size={16} strokeWidth={1.8} color="var(--color-text-muted)" style={{ flexShrink: 0 }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${totalActive} tools...`}
                aria-label="Filter utilities"
                style={{
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  fontSize: '13.5px',
                  color: 'var(--color-text)',
                  width: '100%',
                  minWidth: 0,
                }}
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear filter"
                  style={{
                    border: 'none',
                    background: 'var(--color-bg-alt)',
                    color: 'var(--color-text-secondary)',
                    borderRadius: '999px',
                    width: '22px',
                    height: '22px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <X size={12} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  title="Open full command palette"
                  style={{
                    background: 'var(--color-bg-alt)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    padding: '2px 7px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    color: 'var(--color-text-muted)',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  Ctrl K
                </button>
              )}
            </div>
          </div>

          <CategoryTabs
            selectedCategory={searchQuery.trim() ? 'all' : selectedCategory}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              setSearchQuery('');
            }}
          />
        </div>

        {/* Bento Grid */}
        {filteredTools.length === 0 ? (
          <div
            style={{
              padding: '56px 20px',
              textAlign: 'center',
              backgroundColor: 'var(--color-bg-card)',
              border: '1px solid var(--color-border)',
              borderRadius: '20px',
              fontSize: '14px',
              color: 'var(--color-text-secondary)',
            }}
          >
            No tools found for &ldquo;{searchQuery}&rdquo;. Try another keyword.
          </div>
        ) : (
          <div className="bento-tools-grid">
            <AnimatePresence mode="popLayout">
              {filteredTools.map((tool, index) => (
                <ToolWorkbenchCard
                  key={tool.id}
                  tool={tool}
                  isFeatured={featuredIndices.has(index)}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
