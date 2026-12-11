// Writes every Claude surface from the skill template and the CLI build, and keeps one version
// everywhere. Run after build:player and build:cli. Output is committed: Claude Code installs
// plugins straight from git, and the website zips the kit without building it.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KIT_SKILL, PLUGIN, ROOT, renderSkill, standaloneSkillFromBuild, writeZips } from './lib/packages.mjs';

const fail = msg => { console.error(`build-plugin: ${msg}`); process.exit(1); };
const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
const writeJson = (p, o) => writeFileSync(p, `${JSON.stringify(o, null, 2)}\n`);

try {
  // 1. One version everywhere, taken from the root package.json. The plugin pins the CLI to it.
  const version = readJson(join(ROOT, 'package.json')).version;
  const files = {
    cli: join(ROOT, 'packages/cli/package.json'),
    plugin: join(PLUGIN, '.claude-plugin/plugin.json'),
    market: join(ROOT, '.claude-plugin/marketplace.json'),
  };
  const cli = readJson(files.cli), plugin = readJson(files.plugin), market = readJson(files.market);
  if (cli.version !== version) { cli.version = version; writeJson(files.cli, cli); }
  if (plugin.version !== version) { plugin.version = version; writeJson(files.plugin, plugin); }
  if (market.metadata?.version !== version || market.plugins.some(p => p.version !== version)) {
    market.metadata = { ...market.metadata, version };
    market.plugins.forEach(p => { p.version = version; });
    writeJson(files.market, market);
  }

  // 2. The plugin: SKILL.md only (it calls the published CLI with npx).
  mkdirSync(join(PLUGIN, 'skills/make'), { recursive: true });
  writeFileSync(join(PLUGIN, 'skills/make/SKILL.md'), renderSkill('plugin', version));

  // 3. The kit: the same skill with the CLI and player bundled in.
  rmSync(KIT_SKILL, { recursive: true, force: true });
  for (const f of standaloneSkillFromBuild(version)) {
    mkdirSync(join(KIT_SKILL, f.name, '..'), { recursive: true });
    writeFileSync(join(KIT_SKILL, f.name), f.data, { mode: f.mode ?? 0o644 });
  }

  // 4. Release zips for GitHub (the website builds its own copies in web-prebuild).
  const sizes = writeZips(join(ROOT, 'dist/release'));
  console.log(`build-plugin: ${version}: plugin, kit and dist/release ready (skill zip ${(sizes.skill / 1e6).toFixed(2)} MB)`);
} catch (err) {
  fail(err.message);
}
