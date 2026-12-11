/**
 * Per-page look and timing: colours, line family, how long a page needs to say its thing,
 * which music section it plays, and how long it lasts in an exported video.
 */
import type { Page } from '@wraipped/core';
import { SHAPES, type Section, type SectionKey } from './score';

export const C = { ink: 0x0a0a0a, paper: 0xf2efe8, ultra: 0x1f3bff, lime: 0xc6ff3d, verm: 0xff4b2b, pink: 0xffb3d1 };

const CARD_LOOKS = [
  { bg: C.pink, fg: C.ink, mode: 2 },
  { bg: C.verm, fg: C.ink, mode: 1 },
  { bg: C.lime, fg: C.ink, mode: 0 },
  { bg: C.ultra, fg: C.paper, mode: 1 },
];

export interface Look {
  bg: number;
  fg: number;
  /** Line family: 0 horizontal, 1 diagonal, 2 vertical, 3 rings. */
  mode: number;
  /** Seconds before the page is done talking and waits for a tap. */
  read: number;
  /** Delay before the punchline appears. */
  capD: number;
  section: SectionKey;
  /** Hard cut with a squeeze, for the big numbers. */
  snap?: boolean;
  /** Sixteenths this page lasts in an exported video (a multiple of 4, so cuts land on the beat). */
  exportSteps: number;
}

export function lookFor(p: Page, card: number): Look {
  switch (p.kind) {
    case 'cold': return { bg: C.ink, fg: C.paper, mode: 0, read: 4.2, capD: 1.4, section: 'cold', exportSteps: 40 };
    case 'year': return { bg: C.ink, fg: C.paper, mode: 0, read: 3.2, capD: 0.8, section: 'year', exportSteps: 36 };
    case 'stat': return { bg: C.ultra, fg: C.paper, mode: 0, read: 2, capD: 0.7, section: 'conv', snap: true, exportSteps: 28 };
    case 'words': return { bg: C.paper, fg: C.ink, mode: 0, read: 3.2, capD: 2.1, section: 'words', exportSteps: 36 };
    case 'hour': return { bg: C.ink, fg: C.lime, mode: 3, read: 2.4, capD: 0.9, section: 'hour', exportSteps: 28 };
    case 'lens': return { bg: C.ink, fg: C.paper, mode: 0, read: 6.5, capD: 0.6, section: 'lens', exportSteps: 56 };
    case 'card': return { ...CARD_LOOKS[card % CARD_LOOKS.length], read: 1.8, capD: 0.6, section: 'card', snap: true, exportSteps: 24 };
    case 'shatter': return { bg: C.paper, fg: C.ink, mode: 0, read: 2.2, capD: 0.3, section: 'shatter', exportSteps: 24 };
    case 'persona': return { bg: C.ink, fg: C.paper, mode: 3, read: 4.5, capD: 2.6, section: 'persona', exportSteps: 48 };
    case 'final': return { bg: C.paper, fg: C.ink, mode: 0, read: 0, capD: 0, section: 'final', exportSteps: 44 };
  }
}

export function looksFor(pages: Page[]): Look[] {
  let card = 0;
  return pages.map(p => lookFor(p, p.kind === 'card' ? card++ : 0));
}

/** The music section for every page: what live playback, export and the audio tests all use. */
export function sectionsFor(pages: Page[]): Section[] {
  let card = 0;
  return looksFor(pages).map((l, i) => ({ key: l.section, k: pages[i].kind === 'card' ? card++ : 0, ...SHAPES[l.section] }));
}
