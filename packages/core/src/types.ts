/**
 * Shared shapes. Every export is normalised into `Conversation[]`, metrics are counted from that,
 * and the story (`Wrapped`) is what the player renders. The player never sees raw exports.
 */

export type Provider = 'chatgpt' | 'claude';

export interface Message {
  role: 'user' | 'assistant';
  text: string;
  /** Epoch milliseconds, or null when the export has no time for this message. */
  time: number | null;
  /** Images or files attached by the user to this message. */
  uploads: number;
}

export interface Conversation {
  id: string;
  provider: Provider;
  title: string;
  /** Epoch milliseconds. */
  created: number;
  messages: Message[];
  /** Answers the user asked to regenerate (ChatGPT branches, Claude retries when the export has them). */
  regenerations: number;
  /** Prompts the user edited and re-sent. */
  edits: number;
  model: string | null;
}

/** What `loadExports` hands back. */
export interface LoadResult {
  conversations: Conversation[];
  providers: Provider[];
  /** First name from the export when it has one (Claude's users.json). */
  name: string | null;
  files: string[];
  warnings: string[];
}

/** A fact for a montage card. Built-in ones come from metrics, custom ones from Claude Code. */
export interface CardFact {
  /** What the number is, in plain words. Shown big above the lines. */
  label: string;
  /** Two or three words for the final poster, e.g. "THANK YOUS". */
  short: string;
  /** Drawn into the lines. Keep it to 8 characters or fewer so it stays readable. */
  value: string;
  /** The punchline under the lines. */
  caption: string;
  sub?: string;
}

export type PageKind = 'cold' | 'year' | 'stat' | 'words' | 'hour' | 'lens' | 'card' | 'shatter' | 'persona' | 'final';

export interface Page {
  id: string;
  kind: PageKind;
  /** What you are looking at, in plain words, shown above the lines. */
  label: string;
  /** Drawn into the lines. A "|" breaks it over two lines. */
  value?: string;
  caption: string;
  sub?: string;
  /** Lens page: what appears after the glass passes. */
  reveal?: string;
  revealSub?: string;
  /** Hour page: the boxed note on the radar. */
  callout?: string;
  /** Year page: 52 weekly weights from 0 to 1. */
  weeks?: number[];
}

export interface Stat {
  label: string;
  value: string;
}

export interface Wrapped {
  version: 1;
  year: number;
  name: string | null;
  providers: Provider[];
  generatedAt: string;
  pages: Page[];
  final: { title: string; stats: Stat[] };
  /** Raw numbers, kept so the story can be rebuilt after edits. */
  metrics: import('./metrics').Metrics;
  /** Facts added by Claude Code, shown first in the montage. */
  custom: CardFact[];
  /** Text edits, keyed "pageId.field", applied on every rebuild. */
  overrides: Record<string, string>;
}

/** An error with a message a non-technical person can act on. */
export class WrappedError extends Error {
  constructor(public code: 'not-zip' | 'no-conversations' | 'unreadable' | 'encrypted' | 'empty-year' | 'too-big', message: string) {
    super(message);
    this.name = 'WrappedError';
  }
}
