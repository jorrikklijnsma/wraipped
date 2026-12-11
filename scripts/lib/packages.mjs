// What ships where. One source (plugins/wraipped/skills/make) feeds every Claude surface:
// the Claude Code plugin, the Claude Code kit, and the skill zip for the Claude app.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const SKILL_SRC = join(ROOT, 'plugins/wraipped/skills/make');
export const KIT = join(ROOT, 'claude-code-kit');

/** Every file under dir, as forward-slash paths relative to it. Skips dotfiles except the ones named. */
export function walk(dir, keepDot = []) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') && !keepDot.includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, keepDot).map(f => `${name}/${f}`));
    else out.push(name);
  }
  return out.sort();
}

/** The plugin skill is named "make" (so it runs as /wraipped:make). Standalone copies are named "wraipped". */
export const standaloneSkillMd = () => readFileSync(join(SKILL_SRC, 'SKILL.md'), 'utf8').replace(/^name: make$/m, 'name: wraipped');

/** Files of the standalone skill folder, keyed by path inside it. */
export function standaloneSkill() {
  for (const f of ['scripts/wraipped.mjs', 'assets/player.html']) {
    if (!existsSync(join(SKILL_SRC, f))) throw new Error(`Missing ${relative(ROOT, join(SKILL_SRC, f))}. Run "npm run build:player && npm run build:cli && npm run build:plugin" first.`);
  }
  return [
    { name: 'SKILL.md', data: Buffer.from(standaloneSkillMd()) },
    { name: 'scripts/wraipped.mjs', data: readFileSync(join(SKILL_SRC, 'scripts/wraipped.mjs')), mode: 0o755 },
    { name: 'assets/player.html', data: readFileSync(join(SKILL_SRC, 'assets/player.html')) },
  ];
}

/** Writes the two downloads: the Claude app skill zip and the Claude Code kit zip. */
export function writeZips(outDir) {
  mkdirSync(outDir, { recursive: true });
  // Claude app: the zip holds one folder whose name matches the skill's name field.
  const skill = zip(standaloneSkill().map(e => ({ ...e, name: `wraipped/${e.name}` })));
  writeFileSync(join(outDir, 'wraipped-skill.zip'), skill);
  // Claude Code kit: the folder as it sits in the repo, dotfiles included.
  const kitFiles = walk(KIT, ['.claude', '.gitignore', '.gitkeep']).map(f => ({
    name: `wraipped-claude-code-kit/${f}`, data: readFileSync(join(KIT, f)), mode: f.endsWith('.mjs') ? 0o755 : 0o644,
  }));
  writeFileSync(join(outDir, 'wraipped-claude-code-kit.zip'), zip(kitFiles));
  return { skill: skill.length, kit: kitFiles.length };
}
