// What ships where. One skill template (packages/cli/skill/SKILL.md) feeds every Claude surface:
//
//   plugins/wraipped              Claude Code plugin, also submitted to Anthropic's directory.
//                                 Markdown, JSON and an icon only: the directory refuses code from
//                                 publishers that aren't Verified, so the skill runs the CLI from npm.
//   claude-code-kit/.claude/...   Claude Code kit: the skill with the CLI and player bundled in.
//   wraipped-skill.zip            Claude app upload: the same bundled skill as the kit.
import { existsSync, readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const PLUGIN = join(ROOT, 'plugins/wraipped');
export const KIT = join(ROOT, 'claude-code-kit');
export const KIT_SKILL = join(KIT, '.claude/skills/wraipped');
const TEMPLATE = join(ROOT, 'packages/cli/skill/SKILL.md');
const CLI_DIST = join(ROOT, 'packages/cli/dist');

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

const ARGUMENT_HINT = 'argument-hint: "[path to the export zip or folder]"\n';

/** How the skill calls the CLI, per surface. `W` is the shorthand the rest of the skill uses. */
const VARIANTS = {
  // The directory version: no scripts in the plugin, no ${...} paths, no allowed-tools grant.
  plugin: version => ({
    name: 'make',
    frontmatter: ARGUMENT_HINT,
    // The directory's word check refuses web addresses and setup steps in plugin files. The one
    // command the skill exists to run stays, pinned and disclosed in the plugin README.
    command: `Every step runs the open-source Wraipped command-line tool, pinned to version ${version}:

\`\`\`
npx --yes wraipped@${version} <command>
\`\`\`

Below, \`W\` stands for \`npx --yes wraipped@${version}\`. The first run fetches the package once, after that it comes from the local cache. The tool itself never touches the network.

It needs Node.js 18 or newer. If \`node --version\` fails or prints an older version, tell the user so, and that the Wraipped website on this plugin's listing does the same in the browser with nothing to set up. Stop there.`,
  }),
  // The kit and the Claude app: the CLI sits next to this file.
  standalone: () => ({
    name: 'wraipped',
    frontmatter: `${ARGUMENT_HINT}allowed-tools: Bash(node "\${CLAUDE_SKILL_DIR}/scripts/wraipped.mjs" *)\n`,
    command: `Every step runs the bundled script with Node:

\`\`\`
node "\${CLAUDE_SKILL_DIR}/scripts/wraipped.mjs" <command>
\`\`\`

Below, \`W\` stands for that whole prefix. If \`\${CLAUDE_SKILL_DIR}\` was not replaced with a real path (the Claude app does not replace it), use the folder this SKILL.md is in, for example \`node /mnt/skills/user/wraipped/scripts/wraipped.mjs\`.

If \`node\` is missing, say that this needs Node.js 18 or newer (nodejs.org), or point to wraipped.com, which does the same in the browser with nothing to install. Stop there.`,
  }),
};

/** Fills the template for one surface. Throws when a placeholder is left over. */
export function renderSkill(variant, version) {
  const v = VARIANTS[variant](version);
  const md = readFileSync(TEMPLATE, 'utf8')
    .replace('{{name}}', v.name)
    .replace('{{frontmatter}}', v.frontmatter)
    .replace('{{command}}', v.command);
  const left = md.match(/\{\{\w+\}\}/);
  if (left) throw new Error(`SKILL.md template: ${left[0]} was not filled`);
  return md;
}

/** The bundled skill folder, built fresh from the CLI and player builds. */
export function standaloneSkillFromBuild(version) {
  for (const f of ['wraipped.mjs', 'player.html']) {
    if (!existsSync(join(CLI_DIST, f))) throw new Error(`Missing ${relative(ROOT, join(CLI_DIST, f))}. Run "npm run build:player && npm run build:cli" first.`);
  }
  return [
    { name: 'SKILL.md', data: Buffer.from(renderSkill('standalone', version)) },
    { name: 'scripts/wraipped.mjs', data: readFileSync(join(CLI_DIST, 'wraipped.mjs')), mode: 0o755 },
    { name: 'assets/player.html', data: readFileSync(join(CLI_DIST, 'player.html')) },
  ];
}

/** The bundled skill folder as committed in the kit. Used where nothing is built (Vercel). */
export function standaloneSkillFromKit() {
  return walk(KIT_SKILL).map(name => ({ name, data: readFileSync(join(KIT_SKILL, name)), mode: name.endsWith('.mjs') ? 0o755 : 0o644 }));
}

/** Writes the two downloads: the Claude app skill zip and the Claude Code kit zip. */
export function writeZips(outDir) {
  mkdirSync(outDir, { recursive: true });
  // Claude app: the zip holds one folder whose name matches the skill's name field.
  const skill = zip(standaloneSkillFromKit().map(e => ({ ...e, name: `wraipped/${e.name}` })));
  writeFileSync(join(outDir, 'wraipped-skill.zip'), skill);
  // Claude Code kit: the folder as it sits in the repo, dotfiles included.
  const kitFiles = walk(KIT, ['.claude', '.gitignore', '.gitkeep']).map(f => ({
    name: `wraipped-claude-code-kit/${f}`, data: readFileSync(join(KIT, f)), mode: f.endsWith('.mjs') ? 0o755 : 0o644,
  }));
  writeFileSync(join(outDir, 'wraipped-claude-code-kit.zip'), zip(kitFiles));
  return { skill: skill.length, kit: kitFiles.length };
}
