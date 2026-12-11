/** "Watch an example": a made-up year, run through the same story builder as real data. */
import type { Metrics } from './metrics';
import { rebuild } from './story';
import type { Wrapped } from './types';

const weeks = (() => {
  const month = [0.07, 0.065, 0.085, 0.08, 0.085, 0.075, 0.07, 0.03, 0.085, 0.1, 0.145, 0.11];
  let seed = 9;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const w = Array.from({ length: 52 }, (_, i) => month[Math.min(11, Math.floor(i / 4.34))] * (0.7 + rnd() * 0.6));
  for (const i of [31, 32, 33]) w[i] *= 0.18;
  const max = Math.max(...w);
  return w.map(v => Math.round((v / max) * 1000) / 1000);
})();

const metrics: Metrics = {
  year: 2026, daysInRange: 365, lastDay: '2026-12-31',
  conversations: 6118, userMessages: 48210, assistantMessages: 48210, wordsSent: 412_880, wordsReceived: 3_190_400,
  activeDays: 341, longestStreak: 64, weeks,
  months: [3400, 3100, 4100, 3900, 4100, 3600, 3400, 1300, 4100, 4800, 7000, 5410],
  hours: [5200, 4900, 3100, 1900, 1100, 400, 300, 600, 1200, 1700, 1900, 1800, 1500, 1600, 1700, 1800, 1700, 1500, 1400, 1600, 2100, 2600, 3200, 4100],
  weekdays: [7900, 6200, 6100, 6000, 6300, 6400, 9310],
  peakHour: 1, nightShare: 0.38, earlyShare: 0.05, weekendShare: 0.36,
  busiestDay: { date: '2026-03-14', messages: 212, title: 'Surprise party for Sam' },
  longestChat: { title: 'Lisbon trip, day by day', messages: 312, date: '2026-05-02' },
  firstChat: { title: 'New year resolutions that stick', date: '2026-01-01' },
  latestNight: { time: '04:12', date: '2026-11-09', title: 'Is it normal that my sourdough screams' },
  thanks: 1284, please: 2210, sorry: 34, shouting: 41, questions: 21_000, errors: 230, topError: 'TypeError', codeMessages: 900, uploads: 120,
  word: { word: 'actually', count: 1906, chats: 1140, isTic: true },
  titleWords: [{ word: 'sourdough', count: 41 }, { word: 'lisbon', count: 33 }, { word: 'resume', count: 28 }],
  regenerations: 418, edits: 160, oneMessageChats: 610, avgWords: 8.6, replyRatio: 7.7, topModel: 'gpt-5',
};

export const DEMO: Wrapped = rebuild({
  version: 1, year: 2026, name: null, providers: ['chatgpt'], generatedAt: '2026-12-31T12:00:00.000Z',
  pages: [], final: { title: '', stats: [] }, metrics, custom: [], overrides: {},
});
