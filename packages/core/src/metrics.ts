/**
 * Count everything once, in the viewer's local time. Every number in the story comes from here,
 * so a fact on screen can always be traced back to a count.
 */
import { ERROR, PLEASE, QUESTION, SORRY, STOPWORDS, THANKS, TICS, TIC_ALIAS, TITLE_FILLER, countWords, errorName, hasCode, isShouting, tokens } from './text';
import { WrappedError, type Conversation } from './types';

export interface DayFact { date: string; messages: number; title: string }

export interface Metrics {
  year: number;
  /** Days covered: Jan 1 up to the last day with data (365 or 366 for a finished year). */
  daysInRange: number;
  lastDay: string;
  conversations: number;
  userMessages: number;
  assistantMessages: number;
  wordsSent: number;
  wordsReceived: number;
  activeDays: number;
  longestStreak: number;
  /** 52 weekly weights, 0 to 1, by messages sent. */
  weeks: number[];
  months: number[];
  hours: number[];
  /** Sunday first, like Date.getDay(). */
  weekdays: number[];
  peakHour: number | null;
  /** Share of messages sent 00:00 to 04:59. */
  nightShare: number;
  /** Share sent 05:00 to 08:59. */
  earlyShare: number;
  weekendShare: number;
  busiestDay: DayFact | null;
  longestChat: { title: string; messages: number; date: string } | null;
  firstChat: { title: string; date: string } | null;
  /** The message sent closest to sunrise. */
  latestNight: { time: string; date: string; title: string } | null;
  thanks: number;
  please: number;
  sorry: number;
  shouting: number;
  questions: number;
  errors: number;
  topError: string | null;
  codeMessages: number;
  uploads: number;
  word: { word: string; count: number; chats: number; isTic: boolean } | null;
  titleWords: { word: string; count: number }[];
  regenerations: number;
  edits: number;
  oneMessageChats: number;
  avgWords: number;
  replyRatio: number;
  topModel: string | null;
}

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
const dayOfYear = (d: Date) => dayNumber(d) - Math.round(Date.UTC(d.getFullYear(), 0, 1) / DAY) + 1;

/** The latest year, unless it has barely started (an export made in early January). */
export function pickYear(conversations: Conversation[]): number {
  const days = new Map<number, Set<string>>();
  for (const c of conversations) for (const m of c.messages) {
    if (m.role !== 'user') continue;
    const t = m.time ?? c.created;
    if (!t) continue;
    const d = new Date(t);
    const set = days.get(d.getFullYear()) ?? new Set<string>();
    set.add(dayKey(d));
    days.set(d.getFullYear(), set);
  }
  const years = [...days.keys()].sort((a, b) => b - a);
  if (!years.length) throw new WrappedError('empty-year', 'Your export has no dated messages, so there is no year to wrap.');
  if (years.length > 1 && (days.get(years[0])?.size ?? 0) < 21) return years[1];
  return years[0];
}

function top<K>(map: Map<K, number>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const e of map) if (!best || e[1] > best[1]) best = e;
  return best;
}

export function computeMetrics(conversations: Conversation[], year: number = pickYear(conversations)): Metrics {
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  const months = new Array<number>(12).fill(0);
  const weekBuckets = new Array<number>(52).fill(0);
  const perDay = new Map<string, Map<Conversation, number>>();
  const tics = new Map<string, { count: number; chats: Set<Conversation> }>();
  const words = new Map<string, { count: number; chats: Set<Conversation> }>();
  const errorNames = new Map<string, number>();
  const titleWords = new Map<string, number>();
  const models = new Map<string, number>();
  const chatCounts = new Map<Conversation, number>();

  let userMessages = 0, assistantMessages = 0, wordsSent = 0, wordsReceived = 0;
  let thanks = 0, please = 0, sorry = 0, shouting = 0, questions = 0, errors = 0, codeMessages = 0, uploads = 0;
  let regenerations = 0, edits = 0;
  let last = 0;
  let latestNight: { minutes: number; t: number; title: string } | null = null;
  let dataAfterYear = false;

  for (const c of conversations) {
    let inYear = 0;
    let lastUserTime = c.created;
    for (const m of c.messages) {
      const t = m.time ?? (m.role === 'user' ? c.created : lastUserTime);
      if (!t) continue;
      const d = new Date(t);
      if (d.getFullYear() > year) dataAfterYear = true;
      if (d.getFullYear() !== year) continue;

      if (m.role === 'assistant') {
        assistantMessages++;
        wordsReceived += countWords(m.text);
        continue;
      }
      lastUserTime = t;
      inYear++;
      userMessages++;
      last = Math.max(last, t);
      wordsSent += countWords(m.text);
      uploads += m.uploads;
      hours[d.getHours()]++;
      weekdays[d.getDay()]++;
      months[d.getMonth()]++;
      weekBuckets[Math.min(51, Math.floor((dayOfYear(d) - 1) / 7))]++;
      const key = dayKey(d);
      const day = perDay.get(key) ?? new Map<Conversation, number>();
      day.set(c, (day.get(c) ?? 0) + 1);
      perDay.set(key, day);

      if (THANKS.test(m.text)) thanks++;
      if (PLEASE.test(m.text)) please++;
      if (SORRY.test(m.text)) sorry++;
      if (QUESTION.test(m.text)) questions++;
      if (isShouting(m.text)) shouting++;
      if (hasCode(m.text)) codeMessages++;
      if (ERROR.test(m.text)) {
        errors++;
        const name = errorName(m.text);
        if (name) errorNames.set(name, (errorNames.get(name) ?? 0) + 1);
      }
      for (const raw of tokens(m.text)) {
        const w = TIC_ALIAS[raw] ?? raw;
        if (TICS.has(w)) {
          const e = tics.get(w) ?? { count: 0, chats: new Set() };
          e.count++; e.chats.add(c); tics.set(w, e);
        } else if (w.length >= 4 && !STOPWORDS.has(w) && /^\p{L}+$/u.test(w)) {
          const e = words.get(w) ?? { count: 0, chats: new Set() };
          e.count++; e.chats.add(c); words.set(w, e);
        }
      }
      const minutes = d.getHours() * 60 + d.getMinutes();
      if (minutes < 300 && (!latestNight || minutes > latestNight.minutes)) latestNight = { minutes, t, title: c.title };
    }
    if (!inYear) continue;
    chatCounts.set(c, inYear);
    regenerations += c.regenerations;
    edits += c.edits;
    if (c.model) models.set(c.model, (models.get(c.model) ?? 0) + 1);
    for (const w of new Set(tokens(c.title))) {
      if (w.length >= 3 && /^\p{L}+$/u.test(w) && !STOPWORDS.has(w) && !TITLE_FILLER.has(w)) titleWords.set(w, (titleWords.get(w) ?? 0) + 1);
    }
  }

  if (!userMessages) throw new WrappedError('empty-year', `Your export has no messages from ${year}.`);

  // Days covered and streaks, on calendar days in local time.
  const lastDate = new Date(last);
  const daysInRange = dataAfterYear ? dayOfYear(new Date(year, 11, 31)) : dayOfYear(lastDate);
  const dayNums = [...perDay.keys()].map(k => { const [y, mo, da] = k.split('-').map(Number); return dayNumber(new Date(y, mo - 1, da)); }).sort((a, b) => a - b);
  let longestStreak = 0;
  for (let i = 0, run = 0; i < dayNums.length; i++) {
    run = i && dayNums[i] === dayNums[i - 1] + 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
  }

  let busiestDay: DayFact | null = null;
  for (const [date, convs] of perDay) {
    let total = 0;
    for (const n of convs.values()) total += n;
    if (!busiestDay || total > busiestDay.messages) busiestDay = { date, messages: total, title: top(convs)![0].title };
  }

  const longest = top(chatCounts);
  const first = [...chatCounts.keys()].sort((a, b) => a.created - b.created)[0];
  const peak = top(new Map(hours.map((n, h) => [h, n])));
  const max = Math.max(...weekBuckets, 1);
  const ticTop = top(new Map([...tics].map(([w, e]) => [w, e.count])));
  const wordTop = top(new Map([...words].map(([w, e]) => [w, e.count])));
  const word = ticTop && ticTop[1] >= 10
    ? { word: ticTop[0], count: ticTop[1], chats: tics.get(ticTop[0])!.chats.size, isTic: true }
    : wordTop && wordTop[1] >= 5
      ? { word: wordTop[0], count: wordTop[1], chats: words.get(wordTop[0])!.chats.size, isTic: false }
      : null;

  return {
    year,
    daysInRange,
    lastDay: dayKey(lastDate),
    conversations: chatCounts.size,
    userMessages,
    assistantMessages,
    wordsSent,
    wordsReceived,
    activeDays: perDay.size,
    longestStreak,
    weeks: weekBuckets.map(n => Math.round((n / max) * 1000) / 1000),
    months,
    hours,
    weekdays,
    peakHour: peak && peak[1] > 0 ? peak[0] : null,
    nightShare: (hours[0] + hours[1] + hours[2] + hours[3] + hours[4]) / userMessages,
    earlyShare: (hours[5] + hours[6] + hours[7] + hours[8]) / userMessages,
    weekendShare: (weekdays[0] + weekdays[6]) / userMessages,
    busiestDay,
    longestChat: longest ? { title: longest[0].title, messages: longest[1], date: dayKey(new Date(longest[0].created)) } : null,
    firstChat: first ? { title: first.title, date: dayKey(new Date(first.created)) } : null,
    latestNight: latestNight ? { time: `${pad(Math.floor(latestNight.minutes / 60))}:${pad(latestNight.minutes % 60)}`, date: dayKey(new Date(latestNight.t)), title: latestNight.title } : null,
    thanks,
    please,
    sorry,
    shouting,
    questions,
    errors,
    topError: top(errorNames)?.[0] ?? null,
    codeMessages,
    uploads,
    word,
    titleWords: [...titleWords].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w, count]) => ({ word: w, count })),
    regenerations,
    edits,
    oneMessageChats: [...chatCounts.values()].filter(n => n === 1).length,
    avgWords: wordsSent / userMessages,
    replyRatio: wordsSent ? wordsReceived / wordsSent : 0,
    topModel: top(models)?.[0] ?? null,
  };
}
