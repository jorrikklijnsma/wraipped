#!/usr/bin/env node
/**
 * Wraipped CLI. The Claude plugin drives it (in Claude Code and in the Claude app), and it works on its own too.
 *
 *   find [paths...]                      look for ChatGPT or Claude exports (zip or unzipped folder)
 *   build <paths...> [--year 2026]       read the export(s), write .wraipped/, print the summary
 *   summary                              print the summary again
 *   titles [--grep re] [--month 1-12] [--top] [--sample n] [--limit n]
 *   count <regex> [--role user|assistant|any]   how often something comes up, by month and by chat
 *   fact add --label "..." --value "41" --caption "..." [--short "..."] [--sub "..."]
 *   fact list | fact remove <n>
 *   set <page.field> "<text>" | set --list | set --clear <page.field>
 *   render [--out file.html] [--no-open]  write the finished page and open it
 *   clean                                delete .wraipped (your copied chats)
 *
 * Nothing here talks to the network. Your chats stay in .wraipped/ on this computer.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { inflateRaw } from 'node:zlib';
import {
  CONVERSATIONS_FILE, USERS_FILE, fmt, listZip, loadExports, looksLikeZip, makeWrapped, rebuild, WrappedError,
  type CardFact, type InputFile, type Wrapped,
} from '@wraipped/core';

const inflate = async (raw: Uint8Array) => new Uint8Array(await promisify(inflateRaw)(raw));
const DIR = resolve('.wraipped');
const WRAPPED = join(DIR, 'wraipped.json');
const CHATS = join(DIR, 'chats.jsonl');
const HELP = `Wraipped CLI. The Claude plugin drives it (in Claude Code and in the Claude app), and it works on its own too.

  find [paths...]                      look for ChatGPT or Claude exports (zip or unzipped folder)
  build <paths...> [--year 2026]       read the export(s), write .wraipped/, print the summary
  summary                              print the summary again
  titles [--grep re] [--month 1-12] [--top] [--sample n] [--limit n]
  count <regex> [--role user|assistant|any]   how often something comes up, by month and by chat
  fact add --label "..." --value "41" --caption "..." [--short "..."] [--sub "..."]
  fact list | fact remove <n>
  set <page.field> "<text>" | set --list | set --clear <page.field>
  render [--out file.html] [--no-open]  write the finished page and open it
  clean                                delete .wraipped (your copied chats)

Nothing here talks to the network. Your chats stay in .wraipped/ on this computer.`;
const CLAUDE_UPLOADS = '/mnt/user-data/uploads';
const CLAUDE_OUTPUTS = '/mnt/user-data/outputs';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- small helpers ---------- */

function args(argv: string[]) {
  const pos: string[] = [];
  const opt: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { opt[key] = next; i++; } else opt[key] = true;
    } else pos.push(a);
  }
  return { pos, opt };
}
const str = (v: string | true | undefined) => (typeof v === 'string' ? v : undefined);
const tilde = (p: string) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p);
const mb = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

async function fileInput(path: string, name = basename(path)): Promise<InputFile & { close(): Promise<void> }> {
  const fh = await open(path, 'r');
  const { size } = await fh.stat();
  return {
    name, size,
    read: async (offset, length) => { const buf = new Uint8Array(length); await fh.read(buf, 0, length, offset); return buf; },
    close: () => fh.close(),
  };
}

function loadWrapped(): Wrapped {
  if (!existsSync(WRAPPED)) throw new WrappedError('unreadable', 'No .wraipped/wraipped.json here yet. Run `build <export.zip>` first.');
  return JSON.parse(readFileSync(WRAPPED, 'utf8')) as Wrapped;
}
function saveWrapped(w: Wrapped) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(WRAPPED, JSON.stringify(rebuild(w), null, 2));
}

interface ChatLine { id: string; title: string; provider: string; created: number; m: [0 | 1, number | null, string][] }
function* chats(): Generator<ChatLine> {
  if (!existsSync(CHATS)) throw new WrappedError('unreadable', 'No .wraipped/chats.jsonl here yet. Run `build <export.zip>` first.');
  for (const line of readFileSync(CHATS, 'utf8').split('\n')) if (line) yield JSON.parse(line) as ChatLine;
}
const yearOf = (t: number | null, fallback: number) => new Date(t ?? fallback).getFullYear();
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

/* ---------- find ---------- */

type Found = { path: string; kind: 'ChatGPT' | 'Claude' | 'ChatGPT or Claude'; size: number; mtime: number };

async function inspectZip(path: string): Promise<Found | null> {
  const f = await fileInput(path);
  try {
    if (!(await looksLikeZip(f))) return null;
    const names = (await listZip(f)).map(e => e.name);
    if (!names.some(n => CONVERSATIONS_FILE.test(n))) return null;
    const kind = names.some(n => /(^|\/)(chat\.html|export_manifest\.json|message_feedback\.json|user\.json)$/.test(n)) ? 'ChatGPT'
      : names.some(n => /(^|\/)(users|projects|memories)\.json$/.test(n)) ? 'Claude' : 'ChatGPT or Claude';
    const st = statSync(path);
    return { path, kind, size: st.size, mtime: st.mtimeMs };
  } catch {
    return null;
  } finally {
    await f.close();
  }
}

async function find(paths: string[]) {
  // In the Claude app, files you attach land in /mnt/user-data/uploads.
  const roots = paths.length ? paths : [process.cwd(), CLAUDE_UPLOADS, join(homedir(), 'Downloads'), join(homedir(), 'Desktop')].filter(p => existsSync(p));
  const found: Found[] = [];
  const seen = new Set<string>();
  const consider = async (p: string, depth: number) => {
    let st;
    try { st = statSync(p); } catch { return; }
    if (seen.has(p)) return;
    seen.add(p);
    if (st.isFile() && /\.zip$/i.test(p) && st.size > 1000) { const z = await inspectZip(p); if (z) found.push(z); return; }
    if (st.isFile() && CONVERSATIONS_FILE.test(p)) { found.push({ path: p, kind: 'ChatGPT or Claude', size: st.size, mtime: st.mtimeMs }); return; }
    if (!st.isDirectory() || depth > 1) return;
    let names: string[];
    try { names = readdirSync(p); } catch { return; }
    if (names.some(n => CONVERSATIONS_FILE.test(n))) {
      const kind = names.includes('chat.html') || names.includes('user.json') ? 'ChatGPT' : names.includes('users.json') ? 'Claude' : 'ChatGPT or Claude';
      found.push({ path: p, kind, size: st.size, mtime: st.mtimeMs });
      return;
    }
    for (const n of names.slice(0, 400)) if (!n.startsWith('.') && n !== 'node_modules') await consider(join(p, n), depth + 1);
  };
  for (const r of roots) await consider(resolve(r.replace(/^~(?=$|\/)/, homedir())), 0);
  found.sort((a, b) => b.mtime - a.mtime);
  if (!found.length) {
    console.log(`No ChatGPT or Claude export found in ${roots.map(tilde).join(', ')}.

Get one:
  ChatGPT: Settings > Data controls > Export data
  Claude:  Settings > Privacy > Export data
You get an email with a download link. Then run this again, or pass the path: find <path>`);
    return;
  }
  console.log(`Found ${found.length} export${found.length > 1 ? 's' : ''} (newest first):`);
  found.forEach((f, i) => console.log(`  ${i + 1}. ${tilde(f.path)}  (${f.kind}, ${mb(f.size)}, ${new Date(f.mtime).toDateString().slice(4)})`));
}

/* ---------- build ---------- */

async function build(paths: string[], year?: number) {
  if (!paths.length) throw new WrappedError('unreadable', 'Pass the export: build <export.zip or folder>. Run `find` to look for one.');
  const inputs: (InputFile & { close(): Promise<void> })[] = [];
  try {
    for (const p of paths) {
      const abs = resolve(p.replace(/^~(?=$|\/)/, homedir()));
      if (!existsSync(abs)) throw new WrappedError('unreadable', `Can't find ${p}.`);
      if (statSync(abs).isDirectory()) {
        const walk = (dir: string, depth: number): string[] => readdirSync(dir).flatMap(n => {
          const full = join(dir, n);
          if (n.startsWith('.') || n === '__MACOSX') return [];
          if (statSync(full).isDirectory()) return depth < 3 ? walk(full, depth + 1) : [];
          return CONVERSATIONS_FILE.test(n) || USERS_FILE.test(n) || /\.zip$/i.test(n) ? [full] : [];
        });
        for (const f of walk(abs, 0)) inputs.push(await fileInput(f, f.slice(abs.length + 1)));
      } else inputs.push(await fileInput(abs));
    }
    const tty = process.stderr.isTTY;
    const res = await loadExports(inputs, { inflate, onProgress: p => { if (tty) process.stderr.write(`\rReading… ${fmt(p.conversations)} chats`); } });
    if (tty) process.stderr.write('\n');
    const w = makeWrapped(res, { year });
    mkdirSync(DIR, { recursive: true });
    writeFileSync(join(DIR, '.gitignore'), '*\n');
    writeFileSync(CHATS, res.conversations.map(c => JSON.stringify({
      id: c.id, title: c.title, provider: c.provider, created: c.created,
      m: c.messages.map(m => [m.role === 'user' ? 0 : 1, m.time, m.text] as ChatLine['m'][number]),
    } satisfies ChatLine)).join('\n'));
    saveWrapped(w);
    for (const warn of res.warnings) console.log(`note: ${warn}`);
    summary();
  } finally {
    await Promise.all(inputs.map(i => i.close()));
  }
}

/* ---------- summary ---------- */

function summary() {
  const w = loadWrapped();
  const m = w.metrics;
  const providers = w.providers.map(p => (p === 'chatgpt' ? 'ChatGPT' : 'Claude')).join(' + ');
  const busiest = m.months.map((n, i) => [MONTHS[i], n] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([mo, n]) => `${mo} ${fmt(n)}`).join(', ');
  console.log(`
Wraipped ${w.year} · ${providers}${w.name ? ` · ${w.name}` : ''}
${fmt(m.conversations)} conversations · ${fmt(m.userMessages)} messages sent · ${fmt(m.wordsSent)} words · active ${fmt(m.activeDays)} of ${fmt(m.daysInRange)} days
Busiest months: ${busiest}. Peak hour: ${m.peakHour ?? 'n/a'}:00. Night share ${Math.round(m.nightShare * 100)}%.
Title words: ${m.titleWords.slice(0, 10).map(t => `${t.word} (${t.count})`).join(', ') || 'none'}

Pages (id: what it says):`);
  for (const p of w.pages) {
    if (p.kind === 'final') { console.log(`  final: "${w.final.title}" · ${w.final.stats.map(s => `${s.label} ${s.value}`).join(' · ')}`); continue; }
    console.log(`  ${p.id}: ${p.label}${p.value ? ` [${p.value}]` : ''} / ${p.caption}${p.sub ? ` / ${p.sub}` : ''}${p.reveal ? ` / ${p.reveal}` : ''}`);
  }
  console.log(`
Custom facts: ${w.custom.length ? w.custom.map((c, i) => `${i + 1}. ${c.label} [${c.value}]`).join('; ') : 'none yet (up to 3, shown first in the montage)'}
Text edits: ${Object.keys(w.overrides).length ? Object.entries(w.overrides).map(([k, v]) => `${k}="${v}"`).join('; ') : 'none'}`);
}

/* ---------- titles and count: how Claude finds personal facts without reading your chats ---------- */

function titles(opt: Record<string, string | true>) {
  const w = loadWrapped();
  const grep = str(opt.grep) ? new RegExp(str(opt.grep)!, 'i') : null;
  const month = str(opt.month) ? Number(opt.month) - 1 : null;
  let rows = [...chats()].map(c => {
    const own = c.m.filter(([r, t]) => r === 0 && yearOf(t, c.created) === w.year);
    return { c, n: own.length, first: own[0]?.[1] ?? c.created };
  }).filter(r => r.n && (!grep || grep.test(r.c.title)) && (month === null || new Date(r.first).getMonth() === month));
  const total = rows.length;
  if (opt.top) rows.sort((a, b) => b.n - a.n); else rows.sort((a, b) => a.first - b.first);
  const sample = Number(str(opt.sample) ?? 0);
  if (sample > 0 && rows.length > sample) rows = Array.from({ length: sample }, (_, i) => rows[Math.floor((i * rows.length) / sample)]);
  const limit = Number(str(opt.limit) ?? 80);
  console.log(`${fmt(total)} chats${grep ? ` matching /${grep.source}/i` : ''}${month !== null ? ` in ${MONTHS[month]}` : ''}. Showing ${Math.min(limit, rows.length)}:`);
  for (const r of rows.slice(0, limit)) console.log(`  ${day(r.first)}  ${String(r.n).padStart(4)} msgs  ${r.c.title}`);
}

function count(pattern: string | undefined, opt: Record<string, string | true>) {
  if (!pattern) throw new WrappedError('unreadable', 'Pass a pattern: count "sourdough|starter"');
  const w = loadWrapped();
  const re = new RegExp(pattern, 'gi');
  const role = str(opt.role) ?? 'user';
  const months = new Array<number>(12).fill(0);
  const perChat = new Map<string, { title: string; n: number }>();
  let messages = 0, hits = 0, first = Infinity, last = -Infinity;
  for (const c of chats()) {
    for (const [r, t, text] of c.m) {
      if ((role === 'user' && r !== 0) || (role === 'assistant' && r !== 1)) continue;
      if (yearOf(t, c.created) !== w.year) continue;
      const n = text.match(re)?.length ?? 0;
      if (!n) continue;
      messages++; hits += n;
      const ts = t ?? c.created;
      months[new Date(ts).getMonth()]++;
      first = Math.min(first, ts); last = Math.max(last, ts);
      const e = perChat.get(c.id) ?? { title: c.title, n: 0 };
      e.n += n;
      perChat.set(c.id, e);
    }
  }
  console.log(`/${pattern}/i in ${role === 'any' ? 'all' : role === 'user' ? 'your' : 'the AI’s'} messages, ${w.year}:`);
  if (!messages) { console.log('  no matches'); return; }
  console.log(`  ${fmt(hits)} times in ${fmt(messages)} messages across ${fmt(perChat.size)} chats (${day(first)} to ${day(last)})`);
  console.log(`  by month: ${months.map((n, i) => `${MONTHS[i]} ${n}`).join(' · ')}`);
  console.log('  top chats:');
  for (const { title, n } of [...perChat.values()].sort((a, b) => b.n - a.n).slice(0, 8)) console.log(`    ${String(n).padStart(5)}  ${title}`);
}

/* ---------- fact and set: safe, validated edits ---------- */

function fact(sub: string | undefined, pos: string[], opt: Record<string, string | true>) {
  const w = loadWrapped();
  if (sub === 'add') {
    const label = str(opt.label), value = str(opt.value), caption = str(opt.caption);
    if (!label || !value || !caption) throw new WrappedError('unreadable', 'fact add needs --label, --value and --caption.');
    if (w.custom.length >= 3) throw new WrappedError('unreadable', 'Already 3 custom facts. Remove one first: fact remove <n>.');
    if (value.length > 10) throw new WrappedError('unreadable', `--value "${value}" is ${value.length} characters. Keep it to 8 or fewer so it reads in the lines, e.g. "41" or "MAR 14".`);
    if (label.length > 48) throw new WrappedError('unreadable', '--label is too long. Keep it under 48 characters.');
    if (caption.length > 70) throw new WrappedError('unreadable', '--caption is too long. Keep it under 70 characters.');
    const card: CardFact = { label, value, caption, short: str(opt.short) ?? label.split(/\s+/).slice(-2).join(' '), sub: str(opt.sub) };
    w.custom.push(card);
    saveWrapped(w);
    console.log(`Added custom-${w.custom.length}: ${label} [${value}] / ${caption}`);
  } else if (sub === 'remove') {
    const n = Number(pos[0]);
    if (!(n >= 1 && n <= w.custom.length)) throw new WrappedError('unreadable', `No custom fact ${pos[0] ?? ''}. Run: fact list`);
    const [gone] = w.custom.splice(n - 1, 1);
    // Edits pointing at custom cards would now point at the wrong one.
    for (const k of Object.keys(w.overrides)) if (k.startsWith('custom-')) delete w.overrides[k];
    saveWrapped(w);
    console.log(`Removed: ${gone.label}`);
  } else {
    if (!w.custom.length) console.log('No custom facts yet.');
    w.custom.forEach((c, i) => console.log(`  ${i + 1}. ${c.label} [${c.value}] / ${c.caption}${c.sub ? ` / ${c.sub}` : ''}`));
  }
}

const FIELDS = ['label', 'value', 'caption', 'sub', 'reveal', 'revealSub', 'callout'];
function set(pos: string[], opt: Record<string, string | true>) {
  const w = loadWrapped();
  if (opt.list) {
    for (const p of w.pages) {
      if (p.kind === 'final') { console.log(`  final.title = ${w.final.title}`); continue; }
      for (const f of FIELDS) { const v = (p as unknown as Record<string, unknown>)[f]; if (typeof v === 'string') console.log(`  ${p.id}.${f} = ${v}`); }
    }
    return;
  }
  const clear = str(opt.clear);
  if (clear) { delete w.overrides[clear]; saveWrapped(w); console.log(`Back to default: ${clear}`); return; }
  const [key, ...rest] = pos;
  const text = rest.join(' ').trim();
  const [id, field] = (key ?? '').split('.');
  const valid = (id === 'final' && field === 'title') || (w.pages.some(p => p.id === id) && FIELDS.includes(field));
  if (!valid || !text) throw new WrappedError('unreadable', `Usage: set <page.field> "<text>". Valid keys: set --list`);
  if (field === 'value' && text.replace(/\|/g, '').length > 16) throw new WrappedError('unreadable', 'Values are drawn into the lines: keep them short (use "|" to break into two lines).');
  w.overrides[key] = text;
  saveWrapped(w);
  console.log(`${key} = ${text}`);
}

/* ---------- render ---------- */

function template(): string {
  // Next to the script (npm package), the skill layout (kit, Claude app), or the repo's own player build.
  for (const rel of ['./player.html', '../assets/player.html', '../../player/dist/standalone/index.html']) {
    const p = new URL(rel, import.meta.url);
    if (existsSync(p)) return readFileSync(p, 'utf8');
  }
  throw new WrappedError('unreadable', 'The player template is missing. Run it with `npx wraipped@latest`, or run `npm run build` in the repo.');
}

function render(opt: Record<string, string | true>) {
  const w = rebuild(loadWrapped());
  const html = template();
  const slot = '<script type="application/json" id="wraipped-data"></script>';
  if (!html.includes(slot)) throw new WrappedError('unreadable', 'The player template has no data slot. Rebuild it with `npm run build`.');
  const json = JSON.stringify(w).replace(/</g, '\\u003c');
  // In the Claude app, files in /mnt/user-data/outputs are handed to the user.
  const inClaudeApp = existsSync(CLAUDE_OUTPUTS);
  const out = resolve(str(opt.out) ?? join(inClaudeApp ? CLAUDE_OUTPUTS : process.cwd(), `wraipped-${w.year}.html`));
  writeFileSync(out, html.replace(slot, `<script type="application/json" id="wraipped-data">${json}</script>`));
  console.log(`Wrote ${tilde(out)} (${mb(statSync(out).size)}). Open it in a browser, turn the sound on, click through. The page has buttons to download the video for Instagram, TikTok or WhatsApp.`);
  if (opt['no-open'] || inClaudeApp) return;
  const [cmd, argv] = process.platform === 'darwin' ? ['open', [out]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', out]] : ['xdg-open', [out]];
  execFile(cmd, argv as string[], err => { if (err) console.log('Could not open a browser from here. Open the file above yourself.'); });
}

/* ---------- main ---------- */

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, opt } = args(rest);
  switch (cmd) {
    case 'find': return find(pos);
    case 'build': return build(pos, str(opt.year) ? Number(opt.year) : undefined);
    case 'summary': return summary();
    case 'titles': return titles(opt);
    case 'count': return count(pos[0], opt);
    case 'fact': return fact(pos[0], pos.slice(1), opt);
    case 'set': return set(pos, opt);
    case 'render': return render(opt);
    case 'clean': rmSync(DIR, { recursive: true, force: true }); console.log('Deleted .wraipped (your copied chats).'); return;
    default:
      console.log(HELP);
  }
}

main().catch(err => {
  console.error(err instanceof WrappedError ? err.message : `Something went wrong: ${(err as Error).message}`);
  process.exit(1);
});

