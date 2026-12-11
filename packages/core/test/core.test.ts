import { describe, expect, it } from 'vitest';
import { listZip, readEntry } from '../src/zip';
import { loadExports } from '../src/load';
import { parseChatGPT } from '../src/parsers/chatgpt';
import { parseClaude } from '../src/parsers/claude';
import { computeMetrics, pickYear } from '../src/metrics';
import { buildStory, makeWrapped, pickPersona, rebuild } from '../src/story';
import { clockLabel, hourLabel, quote } from '../src/format';
import { WrappedError, type Conversation } from '../src/types';
import { at, claudeConversation, gptConversation, inflate, makeZip, memoryFile } from './helpers';

const json = (x: unknown) => JSON.stringify(x);

describe('zip reader', () => {
  it('lists entries and reads stored and deflated ones', async () => {
    const zip = makeZip([
      { name: 'conversations-000.json', data: '[1,2,3]' },
      { name: 'conversations-001.json', data: '[4]', store: true },
      { name: 'images/a.png', data: new Uint8Array([1, 2, 3]) },
    ]);
    const file = memoryFile('export.zip', zip);
    const entries = await listZip(file);
    expect(entries.map(e => e.name)).toEqual(['conversations-000.json', 'conversations-001.json', 'images/a.png']);
    const text = new TextDecoder().decode(await readEntry(file, entries[0], inflate));
    expect(text).toBe('[1,2,3]');
    expect(new TextDecoder().decode(await readEntry(file, entries[1], inflate))).toBe('[4]');
  });

  it('rejects files that are not zips', async () => {
    await expect(listZip(memoryFile('x.zip', new Uint8Array(64)))).rejects.toBeInstanceOf(WrappedError);
  });
});

describe('ChatGPT parser', () => {
  const raw = gptConversation('c1', 'Sourdough rescue', [
    { user: 'My starter smells like nail polish', at: at(2026, 3, 14, 1, 5), reply: 'That is acetone, feed it more often.', regenerated: 2 },
    { user: 'Show me', at: at(2026, 3, 14, 1, 9), reply: 'Here is a schedule.', image: true, tool: true, edited: 1 },
  ]);

  it('reads the visible thread only', () => {
    const c = parseChatGPT(raw, 0)!;
    expect(c.messages.map(m => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(c.messages[0].text).toBe('My starter smells like nail polish');
    expect(c.messages.some(m => m.text.includes('old answer'))).toBe(false);
    expect(c.messages[2].uploads).toBe(1);
    expect(c.messages[0].time).toBe(at(2026, 3, 14, 1, 5) * 1000);
  });

  it('counts regenerations and edits from the branches', () => {
    const c = parseChatGPT(raw, 0)!;
    expect(c.regenerations).toBe(2);
    expect(c.edits).toBe(1);
    expect(c.model).toBe('gpt-5');
  });

  it('falls back to the newest branch when current_node is missing', () => {
    const c = parseChatGPT(gptConversation('c2', 't', [{ user: 'hi', at: at(2026, 1, 1), reply: 'hello' }], { dropCurrentNode: true }), 0)!;
    expect(c.messages.map(m => m.text)).toEqual(['hi', 'hello']);
  });
});

describe('Claude parser', () => {
  it('prefers text blocks and skips thinking', () => {
    const c = parseClaude(claudeConversation('k1', 'Trip plan', [{ user: 'Plan Lisbon', at: at(2026, 5, 2), reply: 'Day one: Alfama.', image: true }], { blocks: true }), 0)!;
    expect(c.messages.map(m => [m.role, m.text])).toEqual([['user', 'Plan Lisbon'], ['assistant', 'Day one: Alfama.']]);
    expect(c.messages[0].uploads).toBe(1);
    expect(c.provider).toBe('claude');
  });

  it('accepts the "messages" key variant', () => {
    const c = parseClaude(claudeConversation('k2', 'x', [{ user: 'hello', at: at(2026, 5, 2), reply: 'hi' }], { key: 'messages' }), 0)!;
    expect(c.messages).toHaveLength(2);
  });
});

describe('loadExports', () => {
  it('reads a split ChatGPT zip and a Claude zip together, with the name from users.json', async () => {
    const gpt = makeZip([
      { name: 'conversations-000.json', data: json([gptConversation('a', 'A', [{ user: 'one', at: at(2026, 1, 2) }])]) },
      { name: 'conversations-001.json', data: json([gptConversation('b', 'B', [{ user: 'two', at: at(2026, 1, 3) }])]) },
      { name: 'chat.html', data: '<html></html>' },
      { name: '__MACOSX/._conversations-000.json', data: 'junk' },
    ]);
    const claude = makeZip([
      { name: 'conversations.json', data: json([claudeConversation('k', 'K', [{ user: 'three', at: at(2026, 1, 4) }])]) },
      { name: 'users.json', data: json([{ uuid: 'u', full_name: 'Jorrik Klijnsma', email_address: 'x@y.z' }]) },
    ]);
    const res = await loadExports([memoryFile('chatgpt.zip', gpt), memoryFile('claude.zip', claude)], { inflate });
    expect(res.conversations.map(c => c.id)).toEqual(['a', 'b', 'k']);
    expect(res.providers.sort()).toEqual(['chatgpt', 'claude']);
    expect(res.name).toBe('Jorrik');
  });

  it('accepts a loose conversations.json and ignores duplicates', async () => {
    const data = new TextEncoder().encode(json([gptConversation('a', 'A', [{ user: 'one', at: at(2026, 1, 2) }])]));
    const res = await loadExports([memoryFile('conversations.json', data), memoryFile('folder/conversations.json', data)], { inflate });
    expect(res.conversations).toHaveLength(1);
  });

  it('explains when a zip has no chats', async () => {
    const zip = makeZip([{ name: 'readme.txt', data: 'hi' }]);
    await expect(loadExports([memoryFile('x.zip', zip)], { inflate })).rejects.toThrow(/couldn't find any ChatGPT or Claude chats/);
  });
});

/** A small, fully known year, in UTC. */
function sampleYear(): Conversation[] {
  const convs: Conversation[] = [];
  let id = 0;
  const conv = (title: string, times: number[], text = 'hello there', regenerations = 0): void => {
    convs.push({
      id: `c${id++}`, provider: 'chatgpt', title, created: times[0], regenerations, edits: 0, model: 'gpt-5',
      messages: times.flatMap(t => [{ role: 'user' as const, text, time: t, uploads: 0 }, { role: 'assistant' as const, text: 'a b c d', time: t + 1000, uploads: 0 }]),
    });
  };
  // Ten nights in a row at 01:00, each saying "actually" and thanks.
  for (let d = 1; d <= 10; d++) conv(`Night ${d}`, [at(2026, 2, d, 1, 30) * 1000], 'actually thanks, actually', 1);
  // A busy day, mid-afternoon.
  conv('Party planning', Array.from({ length: 20 }, (_, i) => at(2026, 3, 14, 15, i) * 1000), 'Can you help with the party?');
  // One message at 04:12 and an old one from the previous year.
  conv('Why is the sky dark', [at(2026, 4, 1, 4, 12) * 1000], 'why is it dark');
  conv('Last year', [at(2025, 6, 1, 12) * 1000]);
  return convs;
}

describe('metrics', () => {
  const m = computeMetrics(sampleYear(), 2026);

  it('counts the basics for the chosen year only', () => {
    expect(m.conversations).toBe(12);
    expect(m.userMessages).toBe(31);
    expect(m.wordsSent).toBe(10 * 3 + 20 * 6 + 4);
    expect(m.activeDays).toBe(12);
    expect(m.longestStreak).toBe(10);
  });

  it('finds the hours, the busiest day and the latest night', () => {
    expect(m.peakHour).toBe(15);
    expect(m.nightShare).toBeCloseTo(11 / 31);
    expect(m.busiestDay).toEqual({ date: '2026-03-14', messages: 20, title: 'Party planning' });
    expect(m.latestNight).toEqual({ time: '04:12', date: '2026-04-01', title: 'Why is the sky dark' });
    expect(m.daysInRange).toBe(91); // Jan 1 to Apr 1: the year is still running
  });

  it('picks a verbal tic as the word of the year and counts thanks', () => {
    expect(m.word).toEqual({ word: 'actually', count: 20, chats: 10, isTic: true });
    expect(m.thanks).toBe(10);
    expect(m.questions).toBe(20);
    expect(m.regenerations).toBe(10);
  });

  it('weights weeks from 0 to 1', () => {
    expect(m.weeks).toHaveLength(52);
    expect(Math.max(...m.weeks)).toBe(1);
  });

  it('skips a barely started year when picking', () => {
    const convs = sampleYear();
    convs.push({ ...convs[0], id: 'jan', created: at(2027, 1, 3) * 1000, messages: [{ role: 'user', text: 'hi', time: at(2027, 1, 3) * 1000, uploads: 0 }] });
    expect(pickYear(convs)).toBe(2026);
  });
});

describe('story', () => {
  const m = computeMetrics(sampleYear(), 2026);

  it('builds every page in order with plain labels', () => {
    const { pages, final } = buildStory({ metrics: m, name: 'Jorrik', custom: [], overrides: {} });
    const kinds = pages.map(p => p.kind);
    expect(kinds.slice(0, 6)).toEqual(['cold', 'year', 'stat', 'words', 'hour', 'lens']);
    expect(kinds.slice(-3)).toEqual(['shatter', 'persona', 'final']);
    expect(pages[0].label).toBe('Jorrik, this was your 2026 with AI.');
    expect(pages.find(p => p.id === 'hour')!.value).toBe('3 PM');
    expect(final.stats).toHaveLength(6);
  });

  it('puts custom facts first and caps the montage at four cards', () => {
    const custom = [{ label: 'Chats about sourdough', short: 'Sourdough', value: '41', caption: 'Bread is a personality.' }];
    const cards = buildStory({ metrics: m, name: null, custom, overrides: {} }).pages.filter(p => p.kind === 'card');
    expect(cards[0].id).toBe('custom-1');
    expect(cards.length).toBeLessThanOrEqual(4);
  });

  it('applies text overrides and survives a rebuild', () => {
    const w = makeWrapped({ conversations: sampleYear(), providers: ['chatgpt'], name: null }, { year: 2026 });
    const edited = rebuild({ ...w, overrides: { 'persona.caption': 'The sourdough scientist.', 'final.title': 'Bread between the lines.' } });
    expect(edited.pages.find(p => p.id === 'persona')!.caption).toBe('The sourdough scientist.');
    expect(edited.final.title).toBe('Bread between the lines.');
  });

  it('calls a mostly nocturnal user a night owl', () => {
    expect(pickPersona({ ...m, nightShare: 0.4 }).id).toBe('night-owl');
  });
});

describe('format', () => {
  it('formats hours, clocks and long titles', () => {
    expect(hourLabel(0)).toBe('12 AM');
    expect(hourLabel(13)).toBe('1 PM');
    expect(clockLabel('04:12')).toBe('4:12 AM');
    expect(quote('A very long conversation title that goes on and on forever', 20)).toBe('“A very long…”');
  });
});
