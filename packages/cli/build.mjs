// Builds the npm package: one bundled ESM file (core included, no runtime dependencies)
// plus the player template next to it. Needs the player build: npm run build:player.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLAYER = join(HERE, '../player/dist/standalone/index.html');

try {
  if (!existsSync(PLAYER)) throw new Error('no player build. Run "npm run build:player" first.');
  mkdirSync(join(HERE, 'dist'), { recursive: true });
  await build({
    entryPoints: [join(HERE, 'src/wraipped.ts')],
    outfile: join(HERE, 'dist/wraipped.mjs'),
    bundle: true, platform: 'node', format: 'esm', target: 'node18', logLevel: 'warning',
    banner: { js: '// Wraipped CLI, bundled from packages/cli/src/wraipped.ts. Do not edit by hand.' },
  });
  copyFileSync(PLAYER, join(HERE, 'dist/player.html'));
  console.log('cli: dist/wraipped.mjs and dist/player.html ready');
} catch (err) {
  console.error(`cli build: ${err.message}`);
  process.exit(1);
}
