'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { tools } from '@/config/tools';

interface CategoryTabsProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryTabs({ selectedCategory, onSelectCategory }: CategoryTabsProps) {
  const shouldReduceMotion = useReducedMotion();

  const categoryCounts = React.useMemo(() => {
    const active = tools.filter((t) => t.status === 'active');
    const counts: Record<string, number> = { all: active.length };
    active.forEach((t) => {
      counts[t.category] = (counts[t.category] || 0) + 1;
    });
    return counts;
  }, []);

  const hotCount = React.useMemo(() => {
    return tools.filter((t) => t.status === 'active' && t.isHot === true).length;
  }, []);

  const allTabs = [
    { id: 'hot', name: 'Hot Tools', count: hotCount },
    { id: 'image', name: 'Images', count: categoryCounts.image || 0 },
    { id: 'svg-design', name: 'SVG & Design', count: categoryCounts['svg-design'] || 0 },
    { id: 'pdf', name: 'PDF', count: categoryCounts.pdf || 0 },
    { id: 'text', name: 'Text', count: categoryCounts.text || 0 },
    { id: 'developer', name: 'Developer', count: categoryCounts.developer || 0 },
    { id: 'video-audio', name: 'Video & Audio', count: categoryCounts['video-audio'] || 0 },
    { id: 'all', name: 'All Utilities', count: categoryCounts.all || 0 },
  ];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 'clamp(14px, 2.4vw, 28px)',
        overflowX: 'auto',
        borderBottom: '1px solid var(--color-border)',
        width: '100%',
        scrollbarWidth: 'none',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {allTabs.map((tab) => {
        const isActive = selectedCategory === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectCategory(tab.id)}
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'baseline',
              gap: '6px',
              padding: '10px 2px 12px 2px',
              border: 'none',
              backgroundColor: 'transparent',
              color: isActive ? 'var(--color-text)' : 'var(--color-text-secondary)',
              fontSize: '14px',
              fontWeight: isActive ? 700 : 500,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'color 0.15s ease',
            }}
          >
            <span>{tab.name}</span>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 500,
                color: 'var(--color-text-muted)',
                opacity: isActive ? 0.9 : 0.75,
              }}
            >
              {tab.count}
            </span>

            {isActive && (
              <motion.div
                layoutId={shouldReduceMotion ? undefined : 'active-tab-underline'}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: '2.5px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--color-text)',
                }}
                transition={{
                  type: 'spring',
                  stiffness: 460,
                  damping: 36,
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
