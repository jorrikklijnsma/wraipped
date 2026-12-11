// Copies the freshly built player into the plugin, mirrors the skill into the Claude Code kit,
// and checks that versions line up. Run after build:player and build:cli. Output is committed,
// because Claude Code installs plugins straight from the repo without building.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KIT, ROOT, SKILL_SRC, standaloneSkill, writeZips } from './lib/packages.mjs';

const fail = msg => { console.error(`build-plugin: ${msg}`); process.exit(1); };

try {
  // 1. The player template the CLI fills with data.
  const player = join(ROOT, 'packages/player/dist/standalone/index.html');
  mkdirSync(join(SKILL_SRC, 'assets'), { recursive: true });
  try { copyFileSync(player, join(SKILL_SRC, 'assets/player.html')); } catch { fail('no player build. Run "npm run build:player" first.'); }

  // 2. The kit gets the same skill under .claude/skills/wraipped.
  const kitSkill = join(KIT, '.claude/skills/wraipped');
  rmSync(kitSkill, { recursive: true, force: true });
  for (const f of standaloneSkill()) {
    mkdirSync(join(kitSkill, f.name, '..'), { recursive: true });
    writeFileSync(join(kitSkill, f.name), f.data, { mode: f.mode ?? 0o644 });
  }

  // 3. One version everywhere.
  const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
  const pluginJson = join(ROOT, 'plugins/wraipped/.claude-plugin/plugin.json');
  const marketJson = join(ROOT, '.claude-plugin/marketplace.json');
  const plugin = JSON.parse(readFileSync(pluginJson, 'utf8'));
  const market = JSON.parse(readFileSync(marketJson, 'utf8'));
  if (plugin.version !== version || market.plugins.some(p => p.version && p.version !== version)) {
    plugin.version = version;
    market.plugins.forEach(p => { if (p.version) p.version = version; });
    writeFileSync(pluginJson, `${JSON.stringify(plugin, null, 2)}\n`);
    writeFileSync(marketJson, `${JSON.stringify(market, null, 2)}\n`);
    console.log(`build-plugin: set plugin version to ${version}`);
  }

  // 4. Release zips for GitHub (the website builds its own copies in web-prebuild).
  const sizes = writeZips(join(ROOT, 'dist/release'));
  console.log(`build-plugin: plugin, kit and dist/release ready (skill zip ${(sizes.skill / 1e6).toFixed(2)} MB, kit ${sizes.kit} files)`);
} catch (err) {
  fail(err.message);
}
