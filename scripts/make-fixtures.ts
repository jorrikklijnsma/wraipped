/**
 * Writes two made-up exports in the real ChatGPT and Claude formats, for trying the tool and for
 * end-to-end tests: fixtures/chatgpt-export.zip (split conversations-000/001.json, like 2026
 * exports) and fixtures/claude-export.zip. Seeded, so every run produces the same files.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { claudeConversation, gptConversation, makeZip, type Turn } from '../packages/core/test/helpers';

let seed = 20260101;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];

const TOPICS: { titles: string[]; asks: string[]; weight: number }[] = [
  { weight: 3, titles: ['Sourdough starter smells off', 'Sourdough hydration ratios', 'Why is my sourdough flat', 'Sourdough schedule for workdays'],
    asks: ['my starter smells like nail polish, is it dead?', 'actually can you make the schedule work with a 9 to 5', 'what hydration for a first sourdough loaf?', 'thanks! and how long should it proof?'] },
  { weight: 3, titles: ['Fix TypeError in React hook', 'Vite build fails on worker import', 'Debug flaky Playwright test', 'TypeScript generic constraint error'],
    asks: ['```\nTypeError: Cannot read properties of undefined (reading \'map\')\n```\nwhy?', 'still failing. actually the error changed:\nTypeError: x is not a function', 'can you make it shorter?', 'perfect, thanks'] },
  { weight: 2, titles: ['Lisbon itinerary, 4 days', 'Cheap flights to Lisbon', 'Lisbon with a dog'],
    asks: ['plan 4 days in Lisbon, we like food and viewpoints', 'actually we land at 22:00 on day one', 'is Alfama ok with a dog?', 'thank you!!'] },
  { weight: 2, titles: ['Birthday party for Sam', 'Party playlist ideas', 'Surprise party timeline'],
    asks: ['help me plan a surprise party for 30 people', 'what if it rains?', 'ok and a timeline for the evening please', 'amazing, thanks'] },
  { weight: 2, titles: ['Rewrite LinkedIn post', 'Cover letter for frontend role', 'Email to landlord about the heater'],
    asks: ['make this sound less stiff', 'shorter please', 'actually keep the second paragraph', 'SHORTER. ONE PARAGRAPH.'] },
  { weight: 1, titles: ['Why is the sky dark at night', 'Can octopuses dream', 'How do noise cancelling headphones work'],
    asks: ['why is the sky dark if there are infinite stars?', 'wait, so the universe has an age?', 'explain it like I am five', 'sorry, one more question'] },
];
const weighted = TOPICS.flatMap(t => Array(t.weight).fill(t));
const REPLY = 'Here is a clear answer with a few steps you can follow, plus one thing to watch out for.';

/** Hours lean late at night, the way the demo persona does. */
function hour(): number {
  const r = rnd();
  return r < 0.35 ? Math.floor(rnd() * 3) : r < 0.5 ? 22 + Math.floor(rnd() * 2) : 9 + Math.floor(rnd() * 12);
}

function conversations(n: number, start: number) {
  const out: { title: string; turns: Turn[] }[] = [];
  for (let i = 0; i < n; i++) {
    const topic = pick(weighted);
    const month = Math.min(11, Math.floor(rnd() * rnd() * 4 + rnd() * 11.9));
    if (month === 7 && rnd() < 0.8) continue; // a quiet August
    const d = new Date(Date.UTC(2026, month, 1 + Math.floor(rnd() * 27), hour(), Math.floor(rnd() * 60)));
    const turns: Turn[] = [];
    const len = rnd() < 0.15 ? 1 : 2 + Math.floor(rnd() * rnd() * 30);
    for (let k = 0; k < len; k++) {
      turns.push({
        user: pick(topic.asks), at: Math.floor(d.getTime() / 1000) + k * 90, reply: REPLY,
        regenerated: rnd() < 0.08 ? 1 + Math.floor(rnd() * 2) : 0, edited: rnd() < 0.04 ? 1 : 0, image: rnd() < 0.03,
      });
    }
    out.push({ title: `${pick(topic.titles)}${rnd() < 0.3 ? ' (part 2)' : ''}`, turns });
  }
  return out.map((c, i) => ({ ...c, id: `${start + i}` }));
}

mkdirSync(new URL('../fixtures/', import.meta.url), { recursive: true });

const gpt = conversations(700, 1000).map(c => gptConversation(`gpt-${c.id}`, c.title, c.turns));
const half = Math.ceil(gpt.length / 2);
writeFileSync(new URL('../fixtures/chatgpt-export.zip', import.meta.url), makeZip([
  { name: 'conversations-000.json', data: JSON.stringify(gpt.slice(0, half)) },
  { name: 'conversations-001.json', data: JSON.stringify(gpt.slice(half)) },
  { name: 'user.json', data: JSON.stringify({ id: 'user-x', email: 'you@example.com', chatgpt_plus_user: true }) },
  { name: 'export_manifest.json', data: JSON.stringify({ files: ['conversations-000.json', 'conversations-001.json'] }) },
  { name: 'chat.html', data: '<!doctype html><title>ChatGPT Data Export</title>' },
]));

const claude = conversations(220, 5000).map(c => claudeConversation(`claude-${c.id}`, c.title, c.turns, { blocks: true }));
writeFileSync(new URL('../fixtures/claude-export.zip', import.meta.url), makeZip([
  { name: 'conversations.json', data: JSON.stringify(claude) },
  { name: 'users.json', data: JSON.stringify([{ uuid: 'u-1', full_name: 'Sam Example', email_address: 'sam@example.com' }]) },
  { name: 'projects.json', data: '[]' },
]));
console.log(`fixtures: ${gpt.length} ChatGPT chats, ${claude.length} Claude chats`);
