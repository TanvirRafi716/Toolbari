'use client';

import React from 'react';
import type { ToolDefinition } from '@/config/tools';

interface ToolBentoIllustrationProps {
  tool: ToolDefinition;
  size?: number;
}

/**
 * Custom flat-outline illustrations matching the ToolBari pastel bento card aesthetic.
 * Theme-aware via CSS variables so icons look crisp in both Light and Dark mode.
 */
export function ToolBentoIllustration({ tool, size = 56 }: ToolBentoIllustrationProps) {
  const id = tool.id.toLowerCase();
  const icon = tool.icon;
  const cat = tool.category;

  const stroke = 'var(--bento-ink, #1E2430)';
  const paper = 'var(--bento-paper, #FFFFFF)';
  const sky = 'var(--bento-fill-sky, #C7E6FF)';
  const mint = 'var(--bento-fill-mint, #6BC5A3)';
  const sun = 'var(--bento-fill-sun, #FFD166)';
  const peach = 'var(--bento-fill-peach, #FFE4D6)';
  const blueSoft = 'var(--bento-fill-blue-soft, #E3F2FF)';
  const mintSoft = 'var(--bento-fill-mint-soft, #E6F7F0)';
  const lemon = 'var(--bento-fill-lemon, #FFF0B3)';

  // 1. Background remover / magic image / sparkle / palette / svg-design
  if (
    id.includes('background-remover') ||
    id.includes('bg-remover') ||
    id.includes('remove-background') ||
    id.includes('palette') ||
    id.includes('color') ||
    id.includes('favicon') ||
    cat === 'svg-design'
  ) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <g transform="rotate(-6 32 32)">
          <rect x="8" y="13" width="44" height="34" rx="5" fill={paper} stroke={stroke} strokeWidth="2.4" />
          <rect x="13" y="18" width="34" height="24" rx="2.5" fill={mintSoft} stroke={stroke} strokeWidth="1.8" />
          <path d="M13 36L23 26L32 35L38 29L47 38V42H13V36Z" fill={mint} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="38" cy="23.5" r="3" fill={sun} stroke={stroke} strokeWidth="1.6" />
          <line x1="30" y1="10" x2="30" y2="50" stroke={stroke} strokeWidth="2" strokeDasharray="3 3" />
        </g>
        <path
          d="M49 32L51.2 38.2L57.5 40.5L51.2 42.8L49 49L46.8 42.8L40.5 40.5L46.8 38.2L49 32Z"
          fill={sun}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 2. Video & Audio tools
  if (cat === 'video-audio' || icon === 'Video' || icon === 'Film' || icon === 'Music') {
    if (id.includes('audio') || icon === 'Music') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="7" y="13" width="50" height="38" rx="7" fill={paper} stroke={stroke} strokeWidth="2.4" />
          <rect x="7" y="13" width="50" height="9" rx="4" fill={mintSoft} stroke={stroke} strokeWidth="2" />
          <line x1="17" y1="13" x2="17" y2="22" stroke={stroke} strokeWidth="1.8" />
          <line x1="27" y1="13" x2="27" y2="22" stroke={stroke} strokeWidth="1.8" />
          <line x1="37" y1="13" x2="37" y2="22" stroke={stroke} strokeWidth="1.8" />
          <line x1="47" y1="13" x2="47" y2="22" stroke={stroke} strokeWidth="1.8" />
          <line x1="19" y1="32" x2="19" y2="41" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="25" y1="28" x2="25" y2="44" stroke="#F4A261" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="32" y1="26" x2="32" y2="46" stroke="#E76F51" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="39" y1="29" x2="39" y2="43" stroke={mint} strokeWidth="2.6" strokeLinecap="round" />
          <line x1="45" y1="33" x2="45" y2="40" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    }

    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="7" y="13" width="50" height="38" rx="7" fill={paper} stroke={stroke} strokeWidth="2.4" />
        <line x1="7" y1="22" x2="57" y2="22" stroke={stroke} strokeWidth="2" />
        <line x1="7" y1="42" x2="57" y2="42" stroke={stroke} strokeWidth="2" />
        <line x1="17" y1="13" x2="17" y2="22" stroke={stroke} strokeWidth="1.8" />
        <line x1="27" y1="13" x2="27" y2="22" stroke={stroke} strokeWidth="1.8" />
        <line x1="37" y1="13" x2="37" y2="22" stroke={stroke} strokeWidth="1.8" />
        <line x1="47" y1="13" x2="47" y2="22" stroke={stroke} strokeWidth="1.8" />
        <line x1="17" y1="42" x2="17" y2="51" stroke={stroke} strokeWidth="1.8" />
        <line x1="27" y1="42" x2="27" y2="51" stroke={stroke} strokeWidth="1.8" />
        <line x1="37" y1="42" x2="37" y2="51" stroke={stroke} strokeWidth="1.8" />
        <line x1="47" y1="42" x2="47" y2="51" stroke={stroke} strokeWidth="1.8" />
        <path d="M28 26.5L39 32L28 37.5V26.5Z" fill="#F4A261" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }

  // 3. Image tools
  if (cat === 'image') {
    if (id.includes('passport') || icon === 'UserCheck') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="11" y="10" width="42" height="44" rx="6" fill={paper} stroke={stroke} strokeWidth="2.4" />
          <rect x="16" y="15" width="32" height="34" rx="3" fill={sky} stroke={stroke} strokeWidth="1.8" />
          <circle cx="32" cy="27" r="6" fill={peach} stroke={stroke} strokeWidth="2" />
          <path d="M21 46C22.5 39.5 26.5 36.5 32 36.5C37.5 36.5 41.5 39.5 43 46" fill={mint} stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    }

    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="7" y="11" width="50" height="42" rx="7" fill={paper} stroke={stroke} strokeWidth="2.4" />
        <rect x="12" y="16" width="40" height="32" rx="3.5" fill={sky} stroke={stroke} strokeWidth="2" />
        <path d="M12 41L24 27L34 37L40 31L52 43V48H12V41Z" fill={mint} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="42" cy="24" r="4" fill={sun} stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }

  // 4. PDF tools
  if (cat === 'pdf') {
    if (id.includes('ats') || id.includes('resume')) {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M14 9H37L48 20V53C48 54.6 46.7 56 45 56H14C12.3 56 11 54.6 11 53V12C11 10.3 12.3 9 14 9Z" fill={paper} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M37 9V20H48" fill={peach} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="23" cy="24" r="4" fill={sky} stroke={stroke} strokeWidth="1.9" />
          <line x1="31" y1="24" x2="41" y2="24" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="19" y1="35" x2="36" y2="35" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="19" y1="43" x2="31" y2="43" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="45" cy="45" r="10" fill={mint} stroke={stroke} strokeWidth="2.2" />
          <path d="M40.5 45.2L43.5 48.2L49.8 41.8" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    }

    if (id.includes('edit') || id.includes('sign') || icon === 'Edit') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <path d="M15 9H38L49 20V53C49 54.6 47.7 56 46 56H15C13.3 56 12 54.6 12 53V12C12 10.3 13.3 9 15 9Z" fill={paper} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M38 9V20H49" fill={peach} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="20" y1="27" x2="36" y2="27" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="20" y1="35" x2="32" y2="35" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M36 47L49 34L54 39L41 52L34 54L36 47Z" fill={sun} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    }

    if (id.includes('ppt') || icon === 'Presentation') {
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="10" y="12" width="44" height="32" rx="5" fill={paper} stroke={stroke} strokeWidth="2.4" />
          <rect x="16" y="18" width="16" height="20" rx="2" fill={peach} stroke={stroke} strokeWidth="1.8" />
          <line x1="37" y1="22" x2="48" y2="22" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="37" y1="29" x2="46" y2="29" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="37" y1="36" x2="44" y2="36" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="32" y1="44" x2="32" y2="53" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="22" y1="53" x2="42" y2="53" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    }

    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M16 9H39L50 20V53C50 54.6 48.7 56 47 56H16C14.3 56 13 54.6 13 53V12C13 10.3 14.3 9 16 9Z" fill={paper} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M39 9V20H50" fill={peach} stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <line x1="21" y1="28" x2="41" y2="28" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        <line x1="21" y1="36" x2="41" y2="36" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        <line x1="21" y1="44" x2="33" y2="44" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  // 5. Text tools
  if (cat === 'text') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="9" y="11" width="46" height="42" rx="7" fill={paper} stroke={stroke} strokeWidth="2.4" />
        <rect x="15" y="17" width="16" height="16" rx="3" fill={lemon} stroke={stroke} strokeWidth="1.8" />
        <path d="M19 29L23 20L27 29M20.5 26.5H25.5" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="36" y1="21" x2="48" y2="21" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="36" y1="28" x2="46" y2="28" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="16" y1="40" x2="48" y2="40" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="16" y1="46" x2="36" y2="46" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  // 6. Developer tools: QR, ZIP, Code window
  if (id.includes('qr')) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="10" y="10" width="44" height="44" rx="7" fill={paper} stroke={stroke} strokeWidth="2.4" />
        <rect x="16" y="16" width="12" height="12" rx="2" fill={sky} stroke={stroke} strokeWidth="2" />
        <rect x="36" y="16" width="12" height="12" rx="2" fill={sky} stroke={stroke} strokeWidth="2" />
        <rect x="16" y="36" width="12" height="12" rx="2" fill={sky} stroke={stroke} strokeWidth="2" />
        <rect x="36" y="36" width="5" height="5" fill={stroke} />
        <rect x="43" y="43" width="5" height="5" fill={stroke} />
        <rect x="43" y="36" width="5" height="4" fill="#38BDF8" />
      </svg>
    );
  }

  if (id.includes('zip') || icon === 'Archive' || icon === 'FolderArchive') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="10" y="12" width="44" height="11" rx="4" fill={sky} stroke={stroke} strokeWidth="2.4" />
        <path d="M13 23H51V48C51 50.8 48.8 53 46 53H18C15.2 53 13 50.8 13 48V23Z" fill={paper} stroke={stroke} strokeWidth="2.4" />
        <rect x="25" y="32" width="14" height="7" rx="3" fill={sun} stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }

  // Default Developer / Code Window
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="7" y="12" width="50" height="40" rx="7" fill={paper} stroke={stroke} strokeWidth="2.4" />
      <path d="M7 19C7 15.1 10.1 12 14 12H50C53.9 12 57 15.1 57 19V22H7V19Z" fill={blueSoft} stroke={stroke} strokeWidth="2" />
      <circle cx="14" cy="17" r="1.5" fill={stroke} />
      <circle cx="19.5" cy="17" r="1.5" fill={stroke} />
      <circle cx="25" cy="17" r="1.5" fill={stroke} />
      <path d="M25 31L19 37L25 43" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M39 31L45 37L39 43" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="34.5" y1="29.5" x2="29.5" y2="44.5" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
