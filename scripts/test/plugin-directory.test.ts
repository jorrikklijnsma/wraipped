/**
 * Anthropic's plugin directory only takes plain files from publishers that aren't Verified
 * organizations: Markdown, text, JSON, YAML and a few image types, no scripts, no allowed-tools
 * beyond Read, Grep, Glob and LS, no ${...} paths, 500 KiB of non-image files at most. This test
 * checks plugins/wraipped against those rules, so a build can't quietly break the listing.
 * It is a subset of the directory's own validation, not a replacement for it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PLUGIN = join(__dirname, '../../plugins/wraipped');
const TEXT = new Set(['.md', '.txt', '.json', '.yaml', '.yml']);
const IMAGES = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico']);

function files(dir: string, base = ''): string[] {
  return readdirSync(dir).flatMap(name => {
    const rel = base ? `${base}/${name}` : name;
    return statSync(join(dir, name)).isDirectory() ? files(join(dir, name), rel) : [rel];
  });
}

const all = files(PLUGIN);
const text = all.filter(f => TEXT.has(extname(f).toLowerCase()));
const read = (f: string) => readFileSync(join(PLUGIN, f), 'utf8');
/** Markdown with fenced blocks and inline code spans removed: what the directory reads as prose. */
const prose = (md: string) => md.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

describe('plugins/wraipped meets the directory rules for unverified publishers', () => {
  it('holds only Markdown, JSON, YAML, text and allowed images', () => {
    const bad = all.filter(f => !TEXT.has(extname(f).toLowerCase()) && !IMAGES.has(extname(f).toLowerCase()));
    expect(bad).toEqual([]);
  });

  it('keeps non-image files under 500 KiB together', () => {
    const bytes = text.reduce((n, f) => n + statSync(join(PLUGIN, f)).size, 0);
    expect(bytes).toBeLessThan(500 * 1024);
  });

  it('has no instruction files the directory refuses', () => {
    expect(all.filter(f => /(^|\/)(claude|claude\.local|agents)\.md$/i.test(f))).toEqual([]);
    expect(all.filter(f => f.startsWith('.claude-plugin/') && !/^\.claude-plugin\/(plugin\.json|[^/]+\.(png|jpe?g|webp|gif|ico))$/i.test(f))).toEqual([]);
  });

  it('has no shebangs, NUL bytes or ${...} paths', () => {
    for (const f of text) {
      const s = read(f);
      expect(s.startsWith('#!'), f).toBe(false);
      expect(s.includes('\0'), f).toBe(false);
      expect(s.includes('${'), f).toBe(false);
    }
  });

  it('grants no tools beyond Read, Grep, Glob and LS', () => {
    for (const f of text.filter(x => x.endsWith('.md'))) {
      const front = read(f).match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
      const tools = front.match(/^allowed-?tools:\s*(.*)$/im)?.[1];
      if (tools) for (const t of tools.split(/[,\s]+/).filter(Boolean)) expect(['Read', 'Grep', 'Glob', 'LS'], `${f}: ${t}`).toContain(t);
    }
  });

  it('keeps every @ inside code, so nothing reads as a file import or mention', () => {
    for (const f of text.filter(x => x.endsWith('.md'))) expect(prose(read(f)).includes('@'), f).toBe(false);
  });

  it('names no web addresses in Markdown (link fields in plugin.json carry them)', () => {
    for (const f of text.filter(x => x.endsWith('.md'))) {
      expect(read(f).match(/https?:\/\/\S+|\b[\w-]+\.(com|org|net|io|dev|ai|app)\b|[\w.+-]+@[\w-]+\.[a-z]{2,}\b/gi), f).toBeNull();
    }
  });

  it('pins the CLI to the plugin version', () => {
    const { version } = JSON.parse(read('.claude-plugin/plugin.json'));
    expect(read('skills/make/SKILL.md')).toContain(`npx --yes wraipped@${version}`);
  });
});
