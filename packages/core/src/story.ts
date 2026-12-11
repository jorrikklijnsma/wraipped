/**
 * From numbers to a story: which pages to show, what each one says, and who you were this year.
 * Rule-based on purpose: free, instant, and every line traces back to a count.
 * Claude Code can add custom facts and rewrite text on top through `custom` and `overrides`.
 */
import { clockLabel, dayLabel, fmt, hourLabel, longDate, MONTHS, pct, quote, spell } from './format';
import { computeMetrics, pickYear, type Metrics } from './metrics';
import type { CardFact, LoadResult, Page, Provider, Stat, Wrapped } from './types';

export interface Persona {
  id: string;
  /** Drawn into the lines; "|" breaks it. Keep each line to 8 characters. */
  value: string;
  name: string;
  short: string;
  line: string;
  score: (m: Metrics) => number;
}

const share = (n: number, m: Metrics) => n / Math.max(1, m.userMessages);

export const PERSONAS: Persona[] = [
  { id: 'night-owl', value: 'NIGHT|OWL', name: 'The night owl', short: 'Night owl', line: 'Up when the servers are quiet.', score: m => m.nightShare / 0.15 },
  { id: 'early-bird', value: 'EARLY|BIRD', name: 'The early bird', short: 'Early bird', line: 'Ideas before coffee.', score: m => m.earlyShare / 0.2 },
  { id: 'bug-hunter', value: 'BUG|HUNTER', name: 'The bug hunter', short: 'Bug hunter', line: 'Error in, fix out. All year.', score: m => share(m.errors, m) / 0.08 },
  { id: 'charmer', value: 'THE|CHARMER', name: 'The charmer', short: 'Charmer', line: 'Polite to the machines. Just in case.', score: m => share(m.thanks + m.please, m) / 0.15 },
  { id: 'novelist', value: 'THE|NOVELIST', name: 'The novelist', short: 'Novelist', line: 'Why use ten words when four hundred will do?', score: m => m.avgWords / 80 },
  { id: 'rapid-fire', value: 'RAPID|FIRE', name: 'Rapid fire', short: 'Rapid fire', line: 'Short questions. Lots of them.', score: m => (m.avgWords > 0 ? 12 / m.avgWords : 0) * Math.min(1, m.userMessages / 1500) },
  { id: 'perfectionist', value: 'ONE|MORE|TRY', name: 'The perfectionist', short: 'Perfectionist', line: 'First drafts are for other people.', score: m => (m.regenerations + m.edits) / Math.max(1, m.conversations) / 0.5 },
  { id: 'weekend', value: 'WEEKEND|WARRIOR', name: 'The weekend warrior', short: 'Weekender', line: 'Weekdays are for work. Weekends are for prompts.', score: m => m.weekendShare / 0.4 },
  { id: 'regular', value: 'DAILY|RITUAL', name: 'The regular', short: 'Regular', line: 'Some people journal. You prompt.', score: m => m.activeDays / Math.max(1, m.daysInRange) / 0.75 },
  { id: 'deep-diver', value: 'DEEP|DIVER', name: 'The deep diver', short: 'Deep diver', line: 'Why stop at one answer when there are forty?', score: m => m.userMessages / Math.max(1, m.conversations) / 15 },
  { id: 'curious', value: 'ALWAYS|ASKING', name: 'The curious one', short: 'Curious one', line: 'Every answer came with a new question.', score: m => share(m.questions, m) / 0.5 },
];

export function pickPersona(m: Metrics): Persona {
  let best = PERSONAS[PERSONAS.length - 1];
  let bestScore = 1; // below this nothing stands out, and everyone is curious
  for (const p of PERSONAS) {
    const s = p.score(m);
    if (Number.isFinite(s) && s > bestScore) { best = p; bestScore = s; }
  }
  return best;
}

interface Candidate extends CardFact { id: string; score: number }

/** Every montage fact the numbers support, scored by how remarkable it is. */
export function candidateFacts(m: Metrics): Candidate[] {
  const out: Candidate[] = [];
  const add = (ok: boolean, c: Candidate) => { if (ok) out.push(c); };
  const perDay = m.userMessages / Math.max(1, m.activeDays);

  add(m.thanks >= 10, { id: 'thanks', score: share(m.thanks, m) / 0.02, label: 'Times you said thank you', short: 'Thank yous', value: fmt(m.thanks), caption: 'You never had to.', sub: `That's ${pct(share(m.thanks, m))}% of everything you sent.` });
  if (m.longestChat) add(m.longestChat.messages >= 25, { id: 'longest', score: m.longestChat.messages / 80, label: 'Messages in your longest chat', short: 'Longest chat', value: fmt(m.longestChat.messages), caption: quote(m.longestChat.title), sub: `Started ${longDate(m.longestChat.date)}.` });
  if (m.busiestDay) add(m.busiestDay.messages >= 15, { id: 'busiest', score: m.busiestDay.messages / perDay / 3, label: 'Your busiest day', short: 'Busiest day', value: dayLabel(m.busiestDay.date), caption: `${fmt(m.busiestDay.messages)} messages in one day.`, sub: `Mostly ${quote(m.busiestDay.title)}.` });
  add(m.regenerations >= 20, { id: 'retries', score: m.regenerations / Math.max(1, m.conversations) / 0.1, label: 'Times you asked for a new answer', short: 'Retries', value: fmt(m.regenerations), caption: 'Close, but not quite.', sub: m.edits ? `Plus ${fmt(m.edits)} prompts you rewrote.` : undefined });
  add(m.sorry >= 5, { id: 'sorry', score: m.sorry / 40, label: 'Times you said sorry to an AI', short: 'Sorrys', value: fmt(m.sorry), caption: 'It was never mad at you.' });
  add(m.shouting >= 10, { id: 'caps', score: m.shouting / 40, label: 'Messages in ALL CAPS', short: 'All caps', value: fmt(m.shouting), caption: 'Inside voice, please.' });
  add(m.errors >= 10, { id: 'errors', score: share(m.errors, m) / 0.03, label: 'Error messages you pasted', short: 'Errors', value: fmt(m.errors), caption: m.topError ? `Mostly ${m.topError}.` : 'It worked on your machine.', sub: m.topError ? 'It worked on your machine.' : undefined });
  if (m.latestNight) add(true, { id: 'latest', score: Number(m.latestNight.time.slice(0, 2)) >= 2 ? 1.3 : 0.9, label: 'Your latest message of the year', short: 'Latest', value: clockLabel(m.latestNight.time), caption: quote(m.latestNight.title), sub: `${longDate(m.latestNight.date)}. Could it have waited? No.` });
  add(m.oneMessageChats >= 20, { id: 'ghosted', score: m.oneMessageChats / Math.max(1, m.conversations) / 0.2, label: 'Chats you left after one message', short: 'Ghosted', value: fmt(m.oneMessageChats), caption: 'Ghosted.' });
  add(m.please >= 20 && m.thanks < 10, { id: 'please', score: share(m.please, m) / 0.04, label: 'Times you said please', short: 'Pleases', value: fmt(m.please), caption: 'Manners cost nothing. Tokens do.' });
  add(m.uploads >= 20, { id: 'uploads', score: m.uploads / 200, label: 'Files and images you shared', short: 'Uploads', value: fmt(m.uploads), caption: "Show, don't tell." });
  return out.sort((a, b) => b.score - a.score);
}

const HOUR_LINES: [number, string][] = [
  [5, 'Strictly nocturnal.'], [9, 'Up before the coffee.'], [12, 'Straight to work.'], [14, 'Lunch break, with company.'],
  [18, 'The afternoon slump, solved.'], [22, 'Evening thinker.'], [24, 'One more question before bed.'],
];

function quietMonth(m: Metrics): string | null {
  const lastMonth = Number(m.lastDay.split('-')[1]) - 1;
  const span = m.months.slice(0, lastMonth); // the last month may be partial, so leave it out
  if (span.length < 4) return null;
  const sorted = [...span].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const min = Math.min(...span);
  return min < median * 0.5 ? MONTHS[span.indexOf(min)] : null;
}

const MAX_CARDS = 4;
const EDITABLE = new Set(['label', 'value', 'caption', 'sub', 'reveal', 'revealSub', 'callout']);

export interface StoryInput {
  metrics: Metrics;
  name: string | null;
  custom: CardFact[];
  overrides: Record<string, string>;
}

export function buildStory({ metrics: m, name, custom, overrides }: StoryInput): Pick<Wrapped, 'pages' | 'final'> {
  const pages: Page[] = [];
  const persona = pickPersona(m);

  pages.push({ id: 'cold', kind: 'cold', label: name ? `${name}, this was your ${m.year} with AI.` : `This was your ${m.year} with AI.`, caption: 'One line is one week.' });

  const quiet = quietMonth(m);
  pages.push({
    id: 'year', kind: 'year', label: `Every week of ${m.year}`, caption: 'Thicker line, busier week.',
    sub: `You showed up ${fmt(m.activeDays)} of ${fmt(m.daysInRange)} days.${quiet ? ` ${quiet} was suspiciously quiet.` : ''}`,
    weeks: m.weeks,
  });

  const perDay = m.conversations / Math.max(1, m.daysInRange);
  pages.push({
    id: 'conv', kind: 'stat', label: 'Conversations you started', value: fmt(m.conversations),
    caption: perDay >= 1.5 ? `About ${spell(Math.round(perDay))} a day.` : perDay >= 0.9 ? 'About one a day.' : `About ${spell(Math.max(1, Math.round(perDay * 7)))} a week.`,
    sub: m.longestStreak >= 7 ? `Longest streak: ${fmt(m.longestStreak)} days in a row.` : undefined,
  });

  const novels = m.wordsSent / 90_000;
  pages.push({
    id: 'words', kind: 'words', label: 'Words you sent', value: fmt(m.wordsSent),
    caption: novels >= 1.5 ? `About ${spell(Math.round(novels))} novels.` : novels >= 0.75 ? 'About one novel.' : `About ${fmt(Math.max(1, Math.round(m.wordsSent / 275)))} book pages.`,
    sub: m.replyRatio >= 1.5 ? `It wrote back ${Math.round(m.replyRatio * 10) / 10}× as much.` : undefined,
  });

  if (m.peakHour !== null) {
    const h = m.peakHour;
    pages.push({
      id: 'hour', kind: 'hour', label: 'Your busiest hour', value: hourLabel(h),
      callout: m.nightShare >= 0.08 ? `${pct(m.nightShare)}% AFTER MIDNIGHT` : m.earlyShare >= 0.12 ? `${pct(m.earlyShare)}% BEFORE 9 AM` : `${pct(m.hours[h] / m.userMessages)}% IN THIS HOUR`,
      caption: HOUR_LINES.find(([end]) => h < end)![1],
    });
  }

  if (m.word) {
    pages.push({
      id: 'lens', kind: 'lens', label: 'Your word of the year', value: m.word.word, caption: 'Look closer.',
      reveal: `${fmt(m.word.count)} times.`,
      revealSub: m.word.isTic ? `Across ${fmt(m.word.chats)} chats. You meant it every time.` : `Across ${fmt(m.word.chats)} chats.`,
    });
  }

  const cards: (CardFact & { id: string })[] = [
    ...custom.slice(0, 3).map((c, i) => ({ ...c, id: `custom-${i + 1}` })),
    ...candidateFacts(m),
  ].slice(0, MAX_CARDS);
  for (const c of cards) pages.push({ id: c.id, kind: 'card', label: c.label, value: c.value, caption: c.caption, sub: c.sub });

  pages.push({ id: 'shatter', kind: 'shatter', label: 'Everything you said', caption: `${fmt(m.wordsSent + m.wordsReceived)} words between you.`, sub: 'Read between the lines.' });
  pages.push({ id: 'persona', kind: 'persona', label: 'Your AI persona', value: persona.value, caption: `${persona.name}.`, sub: persona.line });

  const stats: Stat[] = [
    { label: 'Conversations', value: fmt(m.conversations) },
    { label: 'Words sent', value: fmt(m.wordsSent) },
    { label: 'Busiest hour', value: m.peakHour === null ? 'n/a' : hourLabel(m.peakHour) },
    { label: 'Word of the year', value: m.word?.word ?? 'n/a' },
    cards[0] ? { label: cards[0].short, value: cards[0].value } : { label: 'Active days', value: fmt(m.activeDays) },
    { label: 'Persona', value: persona.short },
  ];
  const final = { title: 'Read between the lines.', stats };
  pages.push({ id: 'final', kind: 'final', label: '', caption: '' });

  // Text edits from Claude Code win over the defaults.
  for (const [key, text] of Object.entries(overrides)) {
    const [id, field] = key.split('.');
    if (id === 'final' && field === 'title') { final.title = text; continue; }
    const page = pages.find(p => p.id === id);
    if (page && EDITABLE.has(field)) (page as unknown as Record<string, string>)[field] = text;
  }
  return { pages, final };
}

export function makeWrapped(load: Pick<LoadResult, 'conversations' | 'providers' | 'name'>, opts: { year?: number } = {}): Wrapped {
  const metrics = computeMetrics(load.conversations, opts.year ?? pickYear(load.conversations));
  return rebuild({
    version: 1, year: metrics.year, name: load.name, providers: load.providers as Provider[], generatedAt: new Date().toISOString(),
    pages: [], final: { title: '', stats: [] }, metrics, custom: [], overrides: {},
  });
}

/** Recompute pages after custom facts or text edits change. */
export function rebuild(w: Wrapped): Wrapped {
  return { ...w, ...buildStory({ metrics: w.metrics, name: w.name, custom: w.custom, overrides: w.overrides }) };
}
